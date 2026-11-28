#include "render.hpp"
#include <wincodec.h>
#include "lunasvg.h"
#include "gpu_preview.hpp"
#include <array>
#include <bit>
#include <cmath>
#include <cstring>
#include <fstream>
#include <limits>
#include <thread>

using namespace Gdiplus;
namespace {
using Pdf = void*;
struct Pdfium {
  HMODULE module{};
  void (*init)(){};
  Pdf (*load)(const void*,size_t,const char*){};
  void (*close)(Pdf){};
  int (*count)(Pdf){};
  int (*size)(Pdf,int,double*,double*){};
  Pdf (*page)(Pdf,int){};
  void (*closePage)(Pdf){};
  Pdf (*bitmap)(int,int,int,void*,int){};
  void (*destroy)(Pdf){};
  void (*fill)(Pdf,int,int,int,int,unsigned long){};
  void (*paint)(Pdf,Pdf,int,int,int,int,int,int){};
  unsigned long (*error)(){};
  template<class T> void load_symbol(T& function,const char* name) {
    function=reinterpret_cast<T>(GetProcAddress(module,name));
    if(!function) throw AppError{L"PDFium native API is missing."};
  }
  Pdfium(){
    module=LoadLibraryExW((install_directory()/L"runtime"/L"pdfium.dll").c_str(),nullptr,LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR|LOAD_LIBRARY_SEARCH_SYSTEM32);
    if(!module) throw AppError{L"Missing bundled PDF engine (pdfium.dll)."};
#define PDF(name, api) load_symbol(name,"FPDF" api)
    PDF(init,"_InitLibrary"); PDF(load,"_LoadMemDocument64"); PDF(close,"_CloseDocument");
    PDF(count,"_GetPageCount"); PDF(size,"_GetPageSizeByIndex"); PDF(page,"_LoadPage"); PDF(closePage,"_ClosePage");
    PDF(bitmap,"Bitmap_CreateEx"); PDF(destroy,"Bitmap_Destroy"); PDF(fill,"Bitmap_FillRect");
    PDF(paint,"_RenderPageBitmap"); PDF(error,"_GetLastError");
#undef PDF
    init();
  }
};
Pdfium& pdfium(){ static Pdfium engine;return engine; }
std::recursive_mutex pdf_lock;
struct PdfDocument {
  std::vector<char> bytes;
  Pdfium& api{pdfium()};
  Pdf document{};
  explicit PdfDocument(const fs::path& path){
    std::error_code error;
    const auto size=fs::file_size(path,error);
    if(error||size<5||size>bytes.max_size())throw AppError{L"The PDF is not readable."};
    bytes.resize(size);
    std::ifstream reader(path,std::ios::binary);
    if(!reader.read(bytes.data(),bytes.size()))throw AppError{L"Could not read the selected PDF."};
    document=api.load(bytes.data(),bytes.size(),nullptr);
    if(!document) throw AppError{api.error()==4?L"This PDF requires a password. Import an unlocked copy.":L"Could not read the selected PDF."};
  }
  ~PdfDocument(){if(document){std::lock_guard lock(pdf_lock);api.close(document);}}
};
template<typename T> struct Interface { T* p{}; ~Interface(){if(p)p->Release();} T* operator->()const{return p;} };
struct Apartment {
 HRESULT started{CoInitializeEx(nullptr,COINIT_MULTITHREADED)};
 ~Apartment(){if(SUCCEEDED(started))CoUninitialize();}
};
struct ImageFile {
  Apartment apartment;
  Interface<IWICImagingFactory> factory;
  Interface<IWICBitmapDecoder> decoder;
  Interface<IWICBitmapFrameDecode> frame;
  UINT w{},h{};
  explicit ImageFile(const fs::path& path){
    if(FAILED(CoCreateInstance(CLSID_WICImagingFactory,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&factory.p)))||
       FAILED(factory->CreateDecoderFromFilename(path.c_str(),nullptr,GENERIC_READ,WICDecodeMetadataCacheOnDemand,&decoder.p))||
       FAILED(decoder->GetFrame(0,&frame.p))||FAILED(frame->GetSize(&w,&h))||!w||!h)
      throw AppError{L"The selected JPEG/PNG could not be opened."};
  }
  void write(Bitmap& out,UINT width,UINT height){
    Interface<IWICBitmapScaler> scaler;Interface<IWICFormatConverter> format;
    if(FAILED(factory->CreateBitmapScaler(&scaler.p))||FAILED(scaler->Initialize(frame.p,width,height,WICBitmapInterpolationModeFant))||
       FAILED(factory->CreateFormatConverter(&format.p))||FAILED(format->Initialize(scaler.p,GUID_WICPixelFormat32bppBGRA,WICBitmapDitherTypeNone,nullptr,0,WICBitmapPaletteTypeCustom)))throw AppError{L"Could not scale the still image."};
    Rect r(0,0,width,height);BitmapData bits{};
    if(out.LockBits(&r,ImageLockModeWrite,PixelFormat32bppARGB,&bits)!=Ok)throw AppError{L"Could not allocate the image surface."};
    const auto hr=format->CopyPixels(nullptr,bits.Stride,UINT(bits.Stride)*height,(BYTE*)bits.Scan0);
    out.UnlockBits(&bits);if(FAILED(hr))throw AppError{L"Could not decode this image within available memory."};
  }
};
std::mutex svg_lock;
std::wstring quote(const std::wstring& arg){
  std::wstring out=L"\"";size_t slashes=0;
  for(auto c:arg){
    if(c==L'\\'){++slashes;continue;}
    if(c==L'"')out.append(slashes*2+1,L'\\');else out.append(slashes,L'\\');
    slashes=0;out.push_back(c);
  }
  out.append(slashes*2,L'\\');return out+L'"';
}
struct Handle {
  HANDLE value{};
  Handle()=default;
  explicit Handle(HANDLE h):value(h){}
  Handle(const Handle&)=delete;
  Handle& operator=(const Handle&)=delete;
  ~Handle(){ reset(); }
  explicit operator bool() const {return value&&value!=INVALID_HANDLE_VALUE;}
  void reset(HANDLE next=nullptr){if(*this)CloseHandle(value);value=next;}
};
struct Unpublished {
  fs::path file;
  ~Unpublished(){std::error_code ignored;fs::remove(file,ignored);}
};
void wait_process(HANDLE handle,std::atomic_bool& cancel){
  DWORD state{};
  do{
    if(cancel)throw AppError{L"Export cancelled."};
    state=WaitForSingleObject(handle,30);
  }while(state==WAIT_TIMEOUT);
  DWORD code{};
  if(state!=WAIT_OBJECT_0||!GetExitCodeProcess(handle,&code)||code!=0)throw AppError{L"The native video encoder did not complete. Check free disk space and try again."};
}
}

fs::path install_directory(){
  std::wstring buffer(32768,L'\0');
  const auto length=GetModuleFileNameW(nullptr,buffer.data(),DWORD(buffer.size()));
  if(!length||length>=buffer.size())throw AppError{L"Could not locate the installed application."};
  buffer.resize(length);return fs::path(buffer).parent_path();
}
void initialize_font_resources(){
  // Private, redistributable CJK glyphs keep explicit languages usable without OS language packs.
  const auto file=install_directory()/L"runtime"/L"SourceHanSansSC-Regular.otf";
  if(fs::is_regular_file(file))AddFontResourceExW(file.c_str(),FR_PRIVATE,nullptr);
}
Source::Source(std::vector<fs::path> paths){append(std::move(paths));}
void Source::append(std::vector<fs::path> paths){
  if(paths.empty())throw AppError{L"No source selected."};
  for(const auto& path:paths){
    auto ext=path.extension().wstring();for(auto& c:ext)c=std::towlower(c);
    if(ext==L".pdf"){
      std::lock_guard lock(pdf_lock);auto doc=std::make_shared<PdfDocument>(path);
      const int n=doc->api.count(doc->document);if(n<1)throw AppError{L"No pages in PDF."};
      for(int i=0;i<n;++i){double w=0,h=0;
        if(!doc->api.size(doc->document,i,&w,&h)||!(w>0&&h>0&&std::isfinite(w/h)))throw AppError{L"Invalid page dimensions."};
        ratios.push_back(float(w/h));items.push_back({path,i,Page::PDF,doc});
      }
    }else if(ext==L".svg"){
      std::ifstream in(path,std::ios::binary);std::string data((std::istreambuf_iterator<char>(in)),{});
      std::lock_guard lock(svg_lock);std::shared_ptr<lunasvg::Document> doc=lunasvg::Document::loadFromData(data);
      if(!doc||!(doc->width()>0&&doc->height()>0&&std::isfinite(doc->width()/doc->height())))throw AppError{L"Invalid SVG or empty viewport."};
      ratios.push_back(doc->width()/doc->height());items.push_back({path,0,Page::SVG,doc});
    }else if(ext==L".jpg"||ext==L".jpeg"||ext==L".png"){
      ImageFile image(path);ratios.push_back(float(image.w)/image.h);items.push_back({path,0,Page::Image,{}});
    }else throw AppError{L"Use PDF, JPEG, PNG or SVG."};
    files.push_back(path);
  }
}
std::unique_ptr<Bitmap> Source::raster(int index,int width) const{
  if(index<0||size_t(index)>=ratios.size())throw AppError{L"Source page is out of bounds."};
  const double ratio=ratios[index];
  width=std::max(1,std::min(width,int(std::clamp(4096.0*ratio,1.0,4096.0))));
  const int height=std::max(1,int(std::min(4096.0,std::round(width/ratio))));
  auto image=std::make_unique<Bitmap>(width,height,PixelFormat32bppARGB);
  if(image->GetLastStatus()!=Ok)throw AppError{L"Failed to allocate a page bitmap."};
  const auto& item=items.at(index);
  if(item.kind==Page::Image){ImageFile(item.file).write(*image,width,height);return image;}
  if(item.kind==Page::SVG){
    std::lock_guard lock(svg_lock);
    auto raster=static_cast<lunasvg::Document*>(item.doc.get())->renderToBitmap(width,height);
    if(!raster.data())throw AppError{L"Could not rasterize SVG."};
    Bitmap view(width,height,raster.stride(),PixelFormat32bppPARGB,raster.data());
    Graphics g(image.get());g.SetCompositingMode(CompositingModeSourceCopy);g.DrawImage(&view,0,0);return image;
  }
  std::lock_guard lock(pdf_lock);
  auto& doc=*static_cast<PdfDocument*>(item.doc.get());
  const auto page=doc.api.page(doc.document,item.local);
  if(!page)throw AppError{L"Could not open this PDF page."};
  Rect box(0,0,width,height);BitmapData data{};
  if(image->LockBits(&box,ImageLockModeWrite,PixelFormat32bppARGB,&data)!=Ok){doc.api.closePage(page);throw AppError{L"Failed to access page pixels."};}
  const auto bitmap=doc.api.bitmap(width,height,4,data.Scan0,data.Stride);
  if(bitmap){
    doc.api.fill(bitmap,0,0,width,height,0xffffffff);
    doc.api.paint(bitmap,page,0,0,width,height,0,0x01);
    doc.api.destroy(bitmap);
  }
  image->UnlockBits(&data);doc.api.closePage(page);
  if(!bitmap)throw AppError{L"Native PDF rendering could not allocate a surface."};
  return image;
}
Bitmap& PageCache::get(const Source& source,int page,int width){
  if(current!=&source){reset();current=&source;}
  const float ratio=source.ratios.at(size_t(page));
  const int cap=int(std::clamp(4096.0*ratio,1.0,4096.0));
  const int needed=std::min(cap,std::max(1,(width+127)/128*128));
  auto it=images.find(page);
  if(it!=images.end()&&it->second->GetWidth()>=UINT(needed))return *it->second;
  auto raster=source.raster(page,needed);
  const auto storage=[](Bitmap& image){return uint64_t(4)*image.GetWidth()*image.GetHeight();};
  uint64_t bytes=storage(*raster);
  for(const auto& [key,image]:images)if(key!=page)bytes+=storage(*image);
  // Keep normal stacks warm without retaining 20 UHD bitmaps on a small machine.
  constexpr uint64_t budget=256ull*1024*1024;
  for(auto victim=images.begin();bytes>budget&&victim!=images.end();){
    if(victim->first==page){++victim;continue;}
    bytes-=storage(*victim->second);victim=images.erase(victim);
  }
  return *images.insert_or_assign(page,std::move(raster)).first->second;
}

static std::unique_ptr<GraphicsPath> text_outline(RectF box,const MarkExtra& d){
  constexpr float em=128.f;FontFamily native(L"Source Han Sans SC");const auto* family=native.GetLastStatus()==Ok?&native:FontFamily::GenericSansSerif();
  StringFormat format;format.SetFormatFlags(StringFormatFlagsNoClip|StringFormatFlagsNoWrap);
  auto glyphs=std::make_unique<GraphicsPath>();glyphs->AddString(d.text.c_str(),INT(d.text.size()),family,FontStyleBold,em,PointF(0,0),&format);
  RectF ink{};if(glyphs->GetPointCount()==0||glyphs->GetBounds(&ink)!=Ok||ink.Width<=0||ink.Height<=0)return glyphs;
  const float lineH=em*(family->GetCellAscent(FontStyleBold)+family->GetCellDescent(FontStyleBold))/std::max(1,int(family->GetEmHeight(FontStyleBold)));
  // Measure the unwrapped outline first; enlargement never reflows into the anchor box.
  const float scale=std::min(box.Width/ink.Width,box.Height/std::max(ink.Height,lineH))*std::clamp(d.fontScale,.25f,4.f);
  Matrix fit(scale,0,0,scale,box.X-ink.X*scale,box.Y+(box.Height-ink.Height*scale)/2-ink.Y*scale);glyphs->Transform(&fit);return glyphs;
}
LARect text_ink_bounds(LARect r,const MarkExtra& d,float ratio){
  const float w=std::min(1536.f,1536.f*ratio),h=w/ratio;
  if(!(h>0&&w>0&&std::isfinite(h+w)))return r;
  auto path=text_outline({r.x*w,r.y*h,r.w*w,r.h*h},d);
  RectF bounds{};if(path->GetPointCount()<=0||path->GetBounds(&bounds)!=Ok)return r;
  const float pad=std::max(0.f,d.strokeWidth*h/2000.f);
  return {(bounds.X-pad)/w,(bounds.Y-pad)/h,(bounds.Width+2*pad)/w,(bounds.Height+2*pad)/h};
}
std::unique_ptr<Bitmap> paint_page(Bitmap& source,std::span<const LAPaint> marks,std::span<const MarkExtra> metadata){
  const int width=int(source.GetWidth()),height=int(source.GetHeight());
  if(!width||!height)throw AppError{L"The page has no pixels."};
  std::unique_ptr<Bitmap> page(source.Clone(0,0,width,height,PixelFormat32bppARGB));
  if(!page||page->GetLastStatus()!=Ok)throw AppError{L"Could not allocate a marked page."};
  BitmapData bits{};const Rect area(0,0,width,height);
  if(page->LockBits(&area,ImageLockModeRead|ImageLockModeWrite,PixelFormat32bppARGB,&bits)!=Ok)
    throw AppError{L"Could not access marked page pixels."};
  for(const auto& mark:marks){
    if(mark.kind>LA_UNDERLINE)continue;
    const auto r=mark.rect;
    if(!std::isfinite(r.x+r.y+r.w+r.h+mark.opacity)||r.w<=0||r.h<=0)continue;
    const float weight=std::clamp(mark.opacity,0.f,1.f)*(mark.color&255)/255.f;
    if(weight==0)continue;
    const float left=width*std::clamp(r.x,0.f,1.f),right=width*std::clamp(r.x+r.w,0.f,1.f);
    const float top=height*std::clamp(r.y,0.f,1.f),bottom=height*std::clamp(r.y+r.h,0.f,1.f);
    const int x0=int(std::floor(left)),x1=int(std::ceil(right)),y0=int(std::floor(top)),y1=int(std::ceil(bottom));
    const unsigned blue=(mark.color>>8)&255,green=(mark.color>>16)&255,red=mark.color>>24;
    const unsigned rgb[]{blue,green,red};
    // The interior is the same transform for every pixel.
    std::array<std::array<BYTE,256>,3> tone{};
    if(mark.kind==0)for(int c=0;c<3;++c)for(int i=0;i<256;++i)
      tone[c][i]=BYTE(std::lround(i*(1-weight*(255-rgb[c])/255.f)));
    for(int y=y0;y<y1;++y){
      const float dy=std::min(float(y+1),bottom)-std::max(float(y),top);
      auto* row=static_cast<BYTE*>(bits.Scan0)+ptrdiff_t(y)*bits.Stride;
      for(int x=x0;x<x1;++x){
        const float cover=(std::min(float(x+1),right)-std::max(float(x),left))*dy;
        auto* pixel=row+4*x;
        if(mark.kind==0){
          for(int c=0;c<3;++c)
            pixel[c]=cover==1?tone[c][pixel[c]]:BYTE(std::lround(pixel[c]*(1-weight*cover*(255-rgb[c])/255.f)));
        }else{
          const float above=weight*cover,below=pixel[3]/255.f*(1-above),a=above+below;
          if(a>0)for(int c=0;c<3;++c)pixel[c]=BYTE(std::lround((rgb[c]*above+pixel[c]*below)/a));
          pixel[3]=BYTE(std::lround(a*255));
        }
      }
    }
  }
  page->UnlockBits(&bits);
  Graphics gfx(page.get());gfx.SetSmoothingMode(SmoothingModeAntiAlias);gfx.SetTextRenderingHint(TextRenderingHintAntiAliasGridFit);
  const auto rgba=[](uint32_t c,float a){return Color(BYTE(std::clamp(a,0.f,1.f)*(c&255)),BYTE(c>>24),BYTE(c>>16),BYTE(c>>8));};
  for(const auto& m:marks){
    if(m.kind<LA_BOX||m.kind==LA_SPOTLIGHT)continue;
    const MarkExtra fallback{};const auto& d=m.source_index>=0&&size_t(m.source_index)<metadata.size()?metadata[m.source_index]:fallback;
    const RectF rect(m.rect.x*width,m.rect.y*height,m.rect.w*width,m.rect.h*height);
    const float weight=std::max(.6f,d.weight*height/1000.f); const auto color=rgba(m.color,m.opacity);
    Pen pen(color,weight);SolidBrush ink(color);
    if(m.kind==LA_BOX){pen.SetAlignment(PenAlignmentInset);gfx.DrawRectangle(&pen,rect);}
    else if(m.kind==LA_ARROW){
      const float ax=d.x1*width,ay=d.y1*height,bx=d.x2*width,by=d.y2*height;
      const float len=std::hypot(bx-ax,by-ay);if(len<.1f)continue;
      const float ux=(bx-ax)/len,uy=(by-ay)/len,head=std::min(len*.50f,std::max(weight*4.f,height*.018f));
      gfx.DrawLine(&pen,ax,ay,bx-ux*head*.65f,by-uy*head*.65f);
      const PointF arrow[]={{bx,by},{bx-ux*head-uy*head*.46f,by-uy*head+ux*head*.46f},{bx-ux*head+uy*head*.46f,by-uy*head-ux*head*.46f}};
      gfx.FillPolygon(&ink,arrow,3);
    }else{
      const bool badge=m.kind==LA_NUMBER;float size=std::max(1.f,std::min(rect.Height*.80f, height*.09f));
      const auto content=badge?std::to_wstring(d.number):d.text;
      auto area=rect;
      if(badge){const float side=std::min(rect.Width,rect.Height);area={rect.X+(rect.Width-side)/2,rect.Y+(rect.Height-side)/2,side,side};gfx.FillEllipse(&ink,area);size=side*(content.size()>2?.42f:.57f);}
      if(!badge)size*=std::clamp(d.fontScale,.25f,4.f);
      Font family(L"Source Han Sans SC",size,FontStyleBold,UnitPixel);Font alternate(FontFamily::GenericSansSerif(),size,FontStyleBold,UnitPixel);
      StringFormat align;align.SetAlignment(badge?StringAlignmentCenter:StringAlignmentNear);align.SetLineAlignment(badge?StringAlignmentCenter:StringAlignmentNear);align.SetFormatFlags(StringFormatFlagsNoClip);
      SolidBrush label(badge?Color(color.GetAlpha(),255,255,255):color);
      auto* face=family.GetLastStatus()==Ok?&family:&alternate;
      if(!badge){
        auto glyphs=text_outline(rect,d);
        if(d.strokeWidth>0){Pen outline(rgba(d.strokeColor,m.opacity),std::max(.5f,d.strokeWidth*height/1000.f));outline.SetLineJoin(LineJoinRound);gfx.DrawPath(&outline,glyphs.get());}
        gfx.FillPath(&label,glyphs.get());
      }else gfx.DrawString(content.c_str(),INT(content.size()),face,area,&align,&label);
    }
  }
  return page;
}
Bitmap& PageCache::painted(const Source& source,int page,int width,std::span<const LAPaint> paints,uint64_t* revision,std::span<const MarkExtra> metadata){
  auto& original=get(source,page,width);
  if(paints.empty()){if(revision)*revision=0;return original;}
  auto found=marked.find(page);
  const auto same=[](const LAPaint& a,const LAPaint& b){
    const auto r=a.rect,q=b.rect;
    return a.color==b.color&&a.opacity==b.opacity&&a.progress==b.progress&&a.kind==b.kind&&a.source_index==b.source_index&&r.x==q.x&&r.y==q.y&&r.w==q.w&&r.h==q.h;
  };
  std::vector<MarkExtra> activeExtra;for(auto& m:paints)if(m.kind>=LA_BOX&&m.source_index>=0&&size_t(m.source_index)<metadata.size())activeExtra.push_back(metadata[m.source_index]);
  if(found!=marked.end()&&activeExtra==found->second.extra&&found->second.image->GetWidth()==original.GetWidth()&&found->second.image->GetHeight()==original.GetHeight()&&
      std::equal(paints.begin(),paints.end(),found->second.marks.begin(),found->second.marks.end(),same)){
    if(revision)*revision=found->second.revision;
    return *found->second.image;
  }
  auto image=paint_page(original,paints,metadata);
  constexpr uint64_t budget=128ull*1024*1024;
  auto bytes_of=[](Bitmap& image){return 4ull*image.GetWidth()*image.GetHeight();};
  uint64_t bytes=bytes_of(*image);
  for(const auto& [index,row]:marked)if(index!=page)bytes+=bytes_of(*row.image);
  for(auto it=marked.begin();bytes>budget&&it!=marked.end();){
    if(it->first==page){++it;continue;}
    bytes-=bytes_of(*it->second.image);it=marked.erase(it);
  }
  auto& cached=marked.insert_or_assign(page,MarkedPage{++sequence,{paints.begin(),paints.end()},std::move(activeExtra),std::move(image)}).first->second;
  if(revision)*revision=cached.revision;
  return *cached.image;
}

FilmVeil film_veil(PageCache& cache,std::span<const LALayer> layers,std::span<const LAPaint> marks,std::span<const MarkExtra> extra,std::span<const LAMark> originals){
  const auto light=std::find_if(marks.begin(),marks.end(),[](const auto& p){return p.kind==LA_SPOTLIGHT&&p.presentation>0&&p.progress>0;});
  if(light==marks.end())return {};
  const auto sheet=std::find_if(layers.begin(),layers.end(),[&](const auto& l){return l.page==light->page&&l.rect.w>0&&l.rect.h>0;});if(sheet==layers.end())return {};
  const float raw=light->source_index>=0&&size_t(light->source_index)<originals.size()?originals[light->source_index].opacity:light->opacity;
  const float strength=std::clamp(raw*light->presentation*(light->color&255)/255.f,0.f,1.f);if(strength<=0)return {};
  const float ratio=sheet->rect.w/sheet->rect.h;const int w=std::max(2,int(std::lround(1536.f*std::min(1.f,ratio)))),h=std::max(2,int(std::lround(1536.f*std::min(1.f,1.f/ratio))));
  uint64_t signature=1469598103934665603ull;const auto add=[&](uint32_t v){signature=(signature^v)*1099511628211ull;};
  const auto featherOf=[&](const LAPaint& p){return p.source_index>=0&&size_t(p.source_index)<extra.size()?extra[p.source_index].feather:12.f;};
  add(w);add(h);add(light->color);
  for(const auto& p:marks)if(p.kind==LA_SPOTLIGHT&&p.presentation>0&&p.page==sheet->page){for(float f:{p.rect.x,p.rect.y,p.rect.w,p.rect.h,p.progress,featherOf(p)})add(std::bit_cast<uint32_t>(f));}
  if(!cache.veil||cache.veil->revision!=signature){
    auto v=std::make_unique<VeilImage>();v->w=w+2;v->h=h+2;v->revision=signature;
    std::vector<BYTE> opacity(size_t(v->w)*v->h,255);
    for(const auto& p:marks){
      if(p.kind!=LA_SPOTLIGHT||p.page!=sheet->page||p.presentation<=0||p.progress<=0)continue;
      const auto r=p.rect;const float l=r.x*w,t=r.y*h,rw=r.w*w,rh=r.h*h;
      const float feather=std::max(.001f,std::min(std::min(rw,rh)*.4f,h*std::clamp(featherOf(p),0.f,40.f)/1000.f));
      for(int y=std::max(0,int(std::floor(t-feather)));y<std::min(h,int(std::ceil(t+rh+feather)));++y){
        auto* row=opacity.data()+size_t(y+1)*v->w+1;const float yd=std::min(y+.5f-t,t+rh-y-.5f);
        for(int x=std::max(0,int(std::floor(l-feather)));x<std::min(w,int(std::ceil(l+rw+feather)));++x){
          const float xd=std::min(x+.5f-l,l+rw-x-.5f),u=std::clamp((std::min(xd,yd)+feather)/(2*feather),0.f,1.f);
          row[x]=std::min(row[x],BYTE(255-std::lround(255*(&p==&*light?1.f:std::clamp(p.progress,0.f,1.f))*u*u*(3-2*u))));
        }
      }
    }
    uint32_t lut[256];const auto c=light->color;for(unsigned i=0;i<256;++i)lut[i]=(i<<24)|(((i*(c>>24)+127)/255)<<16)|(((i*(c>>16&255)+127)/255)<<8)|((i*(c>>8&255)+127)/255);
    v->pixels.resize(opacity.size());std::transform(opacity.begin(),opacity.end(),v->pixels.begin(),[&](auto a){return lut[a];});cache.veil=std::move(v);
  }
  return {cache.veil.get(),*sheet,light->color,strength};
}
void paint_film_veil(Graphics& g,LARect film,const FilmVeil& v){
 if(!v.image||v.strength<=0)return;const auto& tex=*v.image;const auto r=v.sheet.rect;const float rad=v.sheet.angle*.01745329252f,c=std::cos(rad),s=std::sin(rad),cx=r.x+r.w/2,cy=r.y+r.h/2;
 PointF points[4];for(int i=0;i<4;++i){float x=(i==1||i==2)?.5f*r.w:-.5f*r.w,y=i>=2?.5f*r.h:-.5f*r.h;points[i]={cx+x*c-y*s,cy+x*s+y*c};}
 GraphicsPath sheet;sheet.AddPolygon(points,4);RectF area(film.x,film.y,film.w,film.h);Region outside(area);outside.Exclude(&sheet);
 const auto state=g.Save();g.SetClip(area,CombineModeIntersect);g.SetCompositingMode(CompositingModeSourceOver);
 const auto rgba=v.color;SolidBrush solid(Color(BYTE(std::lround(v.strength*255)),BYTE(rgba>>24),BYTE(rgba>>16),BYTE(rgba>>8)));g.FillRegion(&solid,&outside);
 Bitmap mask(tex.w,tex.h,4*tex.w,PixelFormat32bppPARGB,(BYTE*)tex.pixels.data());
 ColorMatrix alpha={};for(int i=0;i<5;++i)alpha.m[i][i]=i==3?v.strength:1.f;
 ImageAttributes attr;attr.SetColorMatrix(&alpha);
 PointF destination[]={points[0],points[1],points[3]};g.SetInterpolationMode(InterpolationModeBilinear);
 g.DrawImage(&mask,destination,3,1.f,1.f,float(tex.w-2),float(tex.h-2),UnitPixel,&attr);g.Restore(state);
}
void draw_frame(Graphics& g,const Edit& edit,int frame,int width,int height,PageCache& cache,Sampling sampling){
  g.SetCompositingMode(CompositingModeSourceCopy);
  g.Clear(edit.background==2?Color(0,0,0,0):edit.background==1?Color(255,233,233,229):Color(255,26,28,32));
  if(edit.background==2&&sampling==Sampling::Interactive){
    // Only live software presentation has an opaque checker; alpha export never does.
    static thread_local auto tile=[](){
      auto tile=std::make_unique<Bitmap>(20,20,PixelFormat32bppARGB);
      Graphics t(tile.get());t.Clear(Color(255,74,74,74));SolidBrush light(Color(255,91,91,91));
      t.FillRectangle(&light,0,0,10,10);t.FillRectangle(&light,10,10,10,10);return tile;
    }();
    TextureBrush checker(tile.get(),WrapModeTile);g.FillRectangle(&checker,0,0,width,height);
  }
  g.SetCompositingMode(CompositingModeSourceOver);
  g.SetSmoothingMode(SmoothingModeAntiAlias);
  g.SetInterpolationMode(sampling==Sampling::Interactive?InterpolationModeBilinear:InterpolationModeHighQualityBicubic);
  if(!edit.source||edit.pages.empty())return;
  const auto project=edit.scene();
  int32_t scene_w,scene_h;la_frame_size(edit.aspect,edit.uhd,&scene_w,&scene_h);
  const auto root=g.Save();
  g.ScaleTransform(float(width)/scene_w,float(height)/scene_h);
  std::vector<LALayer> layers(edit.pages.size());
  std::vector<LAPaint> paints(edit.marks.size());
  const auto result=la_scene(&project,frame,layers.data(),int32_t(layers.size()),paints.data(),int32_t(paints.size()));
  const float viewportScale=std::max(float(width)/scene_w,float(height)/scene_h);
  std::vector<LAPaint> pageMarks;
  for(int i=0;i<result.layers;++i){
    const auto& layer=layers[i];const auto r=layer.rect;
    const auto state=g.Save();
    g.TranslateTransform(r.x+r.w/2,r.y+r.h/2);
    g.RotateTransform(layer.angle);
    SolidBrush shadow(Color(BYTE(std::clamp(layer.shadow*80.f,0.f,70.f)),0,0,0));
    g.FillRectangle(&shadow,-r.w/2+3,-r.h/2+4,r.w,r.h);
    const int pageWidth=int(std::ceil(std::min(4096.f,r.w*viewportScale)));
    pageMarks.clear();
    for(int j=0;j<result.marks;++j)if(paints[j].page==layer.page&&paints[j].kind!=LA_SPOTLIGHT)pageMarks.push_back(paints[j]);
    Bitmap& bitmap=cache.painted(*edit.source,layer.page,pageWidth,pageMarks,nullptr,edit.extra);
    g.DrawImage(&bitmap,RectF(-r.w/2,-r.h/2,r.w,r.h));
    g.Restore(state);
  }
  paint_film_veil(g,{0,0,float(scene_w),float(scene_h)},film_veil(cache,std::span(layers).first(result.layers),std::span(paints).first(result.marks),edit.extra,edit.marks));
  g.Restore(root);
}

static std::wstring export_attempt(const Edit& edit,const fs::path& target,std::atomic_bool& cancelled,const std::function<void(int)>& progress,int engine){
  if(!edit.source||edit.pages.empty())throw AppError{L"Select at least one page before exporting."};
  const auto project=edit.scene();const int frames=la_duration(&project);
  if(frames<1||frames>18000)throw AppError{L"Export duration must be no more than five minutes."};
  int32_t width,height;la_frame_size(edit.aspect,edit.uhd,&width,&height);
  const bool alpha=edit.background==2;
  auto temp=target;GUID guid{};
  if(CoCreateGuid(&guid)!=S_OK)throw AppError{L"Could not create an export identity."};
  wchar_t id[40];StringFromGUID2(guid,id,40);
  temp.replace_filename(L".literature-"+std::wstring(id)+(alpha?L".mov":L".mp4"));
  const Unpublished cleanup{temp};
  const fs::path tool=install_directory()/L"runtime"/L"ffmpeg.exe";
  if(!fs::is_regular_file(tool))throw AppError{L"The bundled native video encoder is missing."};
  SECURITY_ATTRIBUTES inherit{sizeof(inherit),nullptr,TRUE};
  HANDLE read{},write{};
  if(!CreatePipe(&read,&write,&inherit,1024*1024))throw AppError{L"Could not open the encoder input."};
  Handle reader(read),writer(write);
  if(!SetHandleInformation(write,HANDLE_FLAG_INHERIT,0))throw AppError{L"Could not configure the encoder input."};
  Handle quiet(CreateFileW(L"NUL",GENERIC_WRITE,FILE_SHARE_READ|FILE_SHARE_WRITE,&inherit,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr));
  if(!quiet)throw AppError{L"Could not open the native encoder log."};
  Handle job(CreateJobObjectW(nullptr,nullptr));
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
  limits.BasicLimitInformation.LimitFlags=JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  if(!job||!SetInformationJobObject(job.value,JobObjectExtendedLimitInformation,&limits,sizeof(limits)))throw AppError{L"Could not set the encoder lifetime."};
  STARTUPINFOW startup{sizeof(startup)};
  startup.dwFlags=STARTF_USESTDHANDLES;
  startup.hStdInput=read;startup.hStdOutput=startup.hStdError=quiet.value;
  const auto bitrate=std::wstring(edit.uhd?L"45M ":L"16M ");
  const auto encoder=alpha?std::wstring(L"-c:v prores_ks -profile:v 4 -pix_fmt yuva444p10le -threads 4 "):(engine==2?L"-c:v h264_nvenc -pix_fmt nv12 -b:v "+bitrate:engine==1?
    L"-c:v h264_mf -hw_encoding 1 -pix_fmt nv12 -b:v "+bitrate:
    L"-c:v libopenh264 -pix_fmt yuv420p -b:v "+bitrate)+L"-movflags +faststart -threads 4 ";
  std::wstring command=quote(tool.wstring())+L" -hide_banner -loglevel error -n -f rawvideo -pixel_format bgra -video_size "+
    std::to_wstring(width)+L"x"+std::to_wstring(height)+L" -framerate 60 -i pipe:0 -an "+encoder+quote(temp.wstring());
  PROCESS_INFORMATION info{};
  if(!CreateProcessW(tool.c_str(),command.data(),nullptr,nullptr,TRUE,CREATE_NO_WINDOW|CREATE_SUSPENDED,nullptr,nullptr,&startup,&info))
    throw AppError{L"Could not launch the bundled native encoder."};
  Handle process(info.hProcess),thread(info.hThread);
  if(!AssignProcessToJobObject(job.value,process.value)){TerminateProcess(process.value,1);throw AppError{L"Could not isolate the native encoder."};}
  if(ResumeThread(thread.value)==DWORD(-1))throw AppError{L"Could not start the native encoder."};
  reader.reset();quiet.reset();thread.reset();
  // Closing the job from a worker unblocks any pending pipe write on cancellation.
  std::jthread watcher([&](std::stop_token stop){
    while(!stop.stop_requested()&&!cancelled)Sleep(15);
    if(cancelled)TerminateJobObject(job.value,1);
  });
  Bitmap bitmap(width,height,PixelFormat32bppARGB);
  if(bitmap.GetLastStatus()!=Ok)throw AppError{L"Could not allocate video frames."};
  Rect box(0,0,width,height);PageCache pages;
  native_preview::Preview gpu;std::vector<BYTE> rgba;bool useGPU=true;int sent=-1;
  for(int frame=0;frame<frames;++frame){
    if(cancelled)throw AppError{L"Export cancelled."};
    if(useGPU)useGPU=gpu.read(width,height,edit,frame,pages,rgba);
    if(useGPU){DWORD n{};if(!WriteFile(writer.value,rgba.data(),DWORD(rgba.size()),&n,nullptr)||n!=rgba.size())throw AppError{L"Encoder stopped."};}
    else {Graphics g(&bitmap);draw_frame(g,edit,frame,width,height,pages);}
    if(!useGPU){
    BitmapData pixels{};
    if(bitmap.LockBits(&box,ImageLockModeRead,PixelFormat32bppARGB,&pixels)!=Ok)throw AppError{L"Could not read native frame pixels."};
    const auto* origin=static_cast<const char*>(pixels.Scan0);
    bool written=true;
    if(pixels.Stride==width*4){
      DWORD count{};const DWORD length=width*height*4;
      written=WriteFile(writer.value,origin,length,&count,nullptr)&&count==length;
    }else{
      for(int row=0;row<height&&written;++row){
        DWORD count{};const DWORD length=width*4;
        written=WriteFile(writer.value,origin+ptrdiff_t(row)*pixels.Stride,length,&count,nullptr)&&count==length;
      }
    }
    bitmap.UnlockBits(&pixels);
    if(!written)throw AppError{cancelled?L"Export cancelled.":alpha?L"The ProRes encoder stopped while writing a frame.":L"The H.264 encoder stopped while writing a frame."};
    }
    const int percent=1+int(frame*96LL/frames);if(percent!=sent){sent=percent;progress(percent);}
  }
  writer.reset();
  wait_process(process.value,cancelled);
  WIN32_FILE_ATTRIBUTE_DATA metadata{};
  if(cancelled||!GetFileAttributesExW(temp.c_str(),GetFileExInfoStandard,&metadata)||
     (!metadata.nFileSizeHigh&&metadata.nFileSizeLow<1024))
    throw AppError{cancelled?L"Export cancelled.":L"The video encoder did not produce a usable file."};
  if(!MoveFileExW(temp.c_str(),target.c_str(),MOVEFILE_WRITE_THROUGH))
    throw AppError{L"Could not publish the video to the chosen path. Existing files are not overwritten."};
  progress(100);
  const auto gpuName=useGPU?L"D3D11 / "+gpu.adapterName():std::wstring(L"GDI+ (D3D11 target or readback unavailable)");
  return gpuName+L" / "+(alpha?L"ProRes 4444":engine==2?L"NVENC":engine==1?L"Media Foundation HW":L"OpenH264 CPU");
}


std::wstring export_movie(const Edit& edit,const fs::path& target,std::atomic_bool& cancelled,const std::function<void(int)>& progress){
  // Media Foundation can reject the GPU/profile or be absent on N editions. The same
  // target is only published by a successful attempt; ProRes 4444 keeps native alpha.
  std::wstring reasons;
  if(edit.background!=2&&!cancelled&&!fs::exists(target)){
    if(native_preview::nvenc11_available()){try{return export_attempt(edit,target,cancelled,progress,2);}catch(const AppError& e){if(cancelled||fs::exists(target))throw;reasons=L"NVENC: "+e.text;}}
    try{return export_attempt(edit,target,cancelled,progress,1)+(reasons.empty()?L"":L" / "+reasons);}
    catch(const AppError& e){if(cancelled||fs::exists(target))throw;reasons+=(reasons.empty()?L"":L" / ")+std::wstring(L"MF: ")+e.text;}
  }
  return export_attempt(edit,target,cancelled,progress,0)+(reasons.empty()?L"":L" / "+reasons);
}
