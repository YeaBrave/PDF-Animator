#pragma once
#include <d2d1.h>
#include <dxgi1_6.h>
#include <d3d11.h>
#include <array>
#include <cstring>
#include <cmath>
#include <gdiplus.h>
#include <memory>
#include <vector>

namespace native_preview {
template<class T> struct Release { void operator()(T* p) const {p->Release();} };
template<class T> using Ref=std::unique_ptr<T,Release<T>>;

inline auto factory_entry(){
  using Signature=HRESULT(WINAPI*)(D2D1_FACTORY_TYPE,REFIID,const D2D1_FACTORY_OPTIONS*,void**);
  // Retained for the executable lifetime; the factory vtable belongs to this system DLL.
  static auto module=LoadLibraryExW(L"d2d1.dll",nullptr,LOAD_LIBRARY_SEARCH_SYSTEM32);
  return module?reinterpret_cast<Signature>(GetProcAddress(module,"D2D1CreateFactory")):nullptr;
}

inline std::vector<Ref<IDXGIAdapter1>> hardware_adapters(){
  IDXGIFactory1* handle{};std::vector<Ref<IDXGIAdapter1>> found;
  if(FAILED(CreateDXGIFactory1(IID_PPV_ARGS(&handle))))return found;Ref<IDXGIFactory1> factory(handle);
  IDXGIFactory6* pref{};factory->QueryInterface(IID_PPV_ARGS(&pref));Ref<IDXGIFactory6> priority(pref);
  for(UINT i=0;;++i){IDXGIAdapter1* one{};const auto hr=priority?priority->EnumAdapterByGpuPreference(i,DXGI_GPU_PREFERENCE_HIGH_PERFORMANCE,IID_PPV_ARGS(&one)):factory->EnumAdapters1(i,&one);
    if(FAILED(hr)||!one)break;Ref<IDXGIAdapter1> adapter(one);DXGI_ADAPTER_DESC1 desc{};
    if(SUCCEEDED(one->GetDesc1(&desc))&&!(desc.Flags&DXGI_ADAPTER_FLAG_SOFTWARE))found.push_back(std::move(adapter));
  }return found;
}
inline bool nvenc11_available(){
  // NvEncodeAPIGetMaxSupportedVersion returns the driver API, not a CUDA toolkit version.
  bool nv=false;for(auto& a:hardware_adapters()){DXGI_ADAPTER_DESC1 d{};if(SUCCEEDED(a->GetDesc1(&d))&&d.VendorId==0x10de)nv=true;}
  if(!nv)return false;auto dll=LoadLibraryExW(L"nvEncodeAPI64.dll",nullptr,LOAD_LIBRARY_SEARCH_SYSTEM32);if(!dll)return false;
  auto get=reinterpret_cast<int (__stdcall*)(uint32_t*)>(GetProcAddress(dll,"NvEncodeAPIGetMaxSupportedVersion"));
  uint32_t v{};const bool ok=get&&get(&v)==0&&v>=0xb1;FreeLibrary(dll);return ok;
}
class Preview {
  struct Texture {Ref<ID2D1Bitmap> bitmap;int page{},width{};uint64_t revision{},used{},bytes{};};
  Ref<ID2D1Factory> factory;
  Ref<ID2D1RenderTarget> target;
  Ref<ID2D1HwndRenderTarget> windowTarget;
  Ref<ID3D11Device> device; Ref<ID3D11DeviceContext> context;
  Ref<ID3D11Texture2D> surface,staging; bool offscreen{};std::wstring activeAdapter;
  Ref<ID2D1SolidColorBrush> ink;
  Ref<ID2D1BitmapBrush> checker,veilBrush;uint64_t veilRevision{};
  std::vector<Texture> textures;
  const Source* source{};
  bool unavailable{};
  uint64_t serial{};
  uint64_t activeBytes{};

  static D2D1_COLOR_F color(float r,float g,float b,float a=1){return {r,g,b,a};}
  static D2D1_RECT_F rect(float x,float y,float w,float h){return {x,y,x+w,y+h};}
  static D2D1::Matrix3x2F rotation(float degrees,float x,float y){
    const float radians=degrees*(3.14159265359f/180.f),c=std::cos(radians),s=std::sin(radians);
    return {c,s,-s,c,x-x*c+y*s,y-x*s-y*c};
  }
  void lost(){
    textures.clear();activeBytes=0;veilBrush.reset();veilRevision=0;checker.reset();ink.reset();target.reset();windowTarget.reset();surface.reset();staging.reset();context.reset();device.reset();
  }
  bool ensure(HWND hwnd,int width,int height){
    if(unavailable)return false;
    if(!factory){
      const auto load=factory_entry();
      if(!load){unavailable=true;return false;}
      ID2D1Factory* ready{};
      if(FAILED(load(D2D1_FACTORY_TYPE_SINGLE_THREADED,__uuidof(ID2D1Factory),nullptr,reinterpret_cast<void**>(&ready)))){
        unavailable=true;return false;
      }
      factory.reset(ready);
    }
    if(!target){
      if(!hwnd){
        offscreen=true;
        for(auto& adapter:hardware_adapters()){
          ID3D11Device* dev{};ID3D11DeviceContext* ctx{};
          if(FAILED(D3D11CreateDevice(adapter.get(),D3D_DRIVER_TYPE_UNKNOWN,nullptr,D3D11_CREATE_DEVICE_BGRA_SUPPORT,nullptr,0,D3D11_SDK_VERSION,&dev,nullptr,&ctx)))continue;
          device.reset(dev);context.reset(ctx);D3D11_TEXTURE2D_DESC spec{};
          spec.Width=width;spec.Height=height;spec.MipLevels=spec.ArraySize=spec.SampleDesc.Count=1;spec.Format=DXGI_FORMAT_B8G8R8A8_UNORM;
          spec.BindFlags=D3D11_BIND_RENDER_TARGET|D3D11_BIND_SHADER_RESOURCE;
          ID3D11Texture2D* texture{};if(FAILED(device->CreateTexture2D(&spec,nullptr,&texture)))continue;surface.reset(texture);
          IDXGISurface* dx{};if(FAILED(surface->QueryInterface(IID_PPV_ARGS(&dx))))continue;Ref<IDXGISurface> dxSurface(dx);
          auto p=D2D1::RenderTargetProperties(D2D1_RENDER_TARGET_TYPE_HARDWARE,D2D1::PixelFormat(spec.Format,D2D1_ALPHA_MODE_PREMULTIPLIED),96,96);
          ID2D1RenderTarget* rt{};if(FAILED(factory->CreateDxgiSurfaceRenderTarget(dx,&p,&rt)))continue;Ref<ID2D1RenderTarget> ready(rt);
          spec.BindFlags=0;spec.Usage=D3D11_USAGE_STAGING;spec.CPUAccessFlags=D3D11_CPU_ACCESS_READ;texture=nullptr;
          if(FAILED(device->CreateTexture2D(&spec,nullptr,&texture)))continue;staging.reset(texture);target=std::move(ready);DXGI_ADAPTER_DESC1 name{};if(SUCCEEDED(adapter->GetDesc1(&name)))activeAdapter=name.Description;break;
        }
        if(!target){unavailable=true;lost();return false;}
      }else{
        auto p=D2D1::RenderTargetProperties(D2D1_RENDER_TARGET_TYPE_HARDWARE,D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM,D2D1_ALPHA_MODE_IGNORE),96,96);
        auto window=D2D1::HwndRenderTargetProperties(hwnd,D2D1::SizeU(width,height),D2D1_PRESENT_OPTIONS_NONE);
        ID2D1HwndRenderTarget* destination{};
        if(FAILED(factory->CreateHwndRenderTarget(p,window,&destination))){unavailable=true;return false;}
        windowTarget.reset(destination);destination->AddRef();target.reset(destination);
      }
      ID2D1SolidColorBrush* brush{};
      if(FAILED(target->CreateSolidColorBrush(color(0,0,0),&brush))){lost();return false;}
      ink.reset(brush);
      const std::array<uint32_t,400> pixels=[](){
        std::array<uint32_t,400> pixels{};
        for(int y=0;y<20;++y)for(int x=0;x<20;++x) pixels[y*20+x]=(x/10+y/10)%2?0xff4a4a4a:0xff5b5b5b;
        return pixels;
      }();
      ID2D1Bitmap* raw{};
      auto bp=D2D1::BitmapProperties(D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM,D2D1_ALPHA_MODE_IGNORE));
      if(SUCCEEDED(target->CreateBitmap(D2D1::SizeU(20,20),pixels.data(),80,bp,&raw))){
        Ref<ID2D1Bitmap> bitmap(raw);
        ID2D1BitmapBrush* brush{};
        if(SUCCEEDED(target->CreateBitmapBrush(raw,D2D1::BitmapBrushProperties(D2D1_EXTEND_MODE_WRAP,D2D1_EXTEND_MODE_WRAP,D2D1_BITMAP_INTERPOLATION_MODE_NEAREST_NEIGHBOR),&brush)))
          checker.reset(brush);
      }
      return true;
    }
    const auto size=target->GetPixelSize();
    if(size.width!=UINT(width)||size.height!=UINT(height))
      if(!windowTarget||FAILED(windowTarget->Resize(D2D1::SizeU(width,height)))){lost();return false;}
    return true;
  }
  ID2D1Bitmap* texture(const Source& current,int page,int width,PageCache& cpu,bool resizing,std::span<const LAPaint> marks,std::span<const MarkExtra> extra){
    auto found=std::find_if(textures.begin(),textures.end(),[&](const Texture& row){return row.page==page;});
    const float ratio=current.ratios.at(page);
    const int cap=int(std::clamp(4096.0*ratio,1.0,4096.0));
    const int need=std::min(cap,std::max(1,(width+127)/128*128));
    if(found!=textures.end()&&marks.empty()&&!found->revision&&(resizing||found->width>=need)){
      found->used=++serial;return found->bitmap.get();
    }
    uint64_t revision{};
    auto& picture=cpu.painted(current,page,resizing&&found!=textures.end()?found->width:need,marks,&revision,extra);
    if(found!=textures.end()&&found->width==int(picture.GetWidth())&&found->revision==revision){
      found->used=++serial;return found->bitmap.get();
    }
    const auto w=picture.GetWidth(),h=picture.GetHeight();
    Gdiplus::Rect region(0,0,INT(w),INT(h));Gdiplus::BitmapData bytes{};
    if(picture.LockBits(&region,Gdiplus::ImageLockModeRead,PixelFormat32bppPARGB,&bytes)!=Gdiplus::Ok)return nullptr;
    ID2D1Bitmap* uploaded{};
    if(bytes.Stride>0){
      auto bp=D2D1::BitmapProperties(D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM,D2D1_ALPHA_MODE_PREMULTIPLIED));
      target->CreateBitmap(D2D1::SizeU(w,h),bytes.Scan0,UINT(bytes.Stride),bp,&uploaded);
    }
    picture.UnlockBits(&bytes);
    if(!uploaded)return nullptr;
    if(found!=textures.end()){activeBytes-=found->bytes;textures.erase(found);}
    const uint64_t storage=uint64_t(4)*w*h;
    while(!textures.empty()&&activeBytes+storage>192ull*1024*1024){
      auto victim=std::min_element(textures.begin(),textures.end(),[](const Texture& a,const Texture& b){return a.used<b.used;});
      activeBytes-=victim->bytes;textures.erase(victim);
    }
    textures.push_back({Ref<ID2D1Bitmap>(uploaded),page,int(w),revision,++serial,storage});activeBytes+=storage;
    return uploaded;
  }

public:
  const std::wstring& adapterName() const{return activeAdapter;}
  bool read(int width,int height,const Edit& edit,int frame,PageCache& cache,std::vector<BYTE>& bytes){
    const RECT film{0,0,width,height};if(!paint(nullptr,width,height,film,edit,frame,cache,false)||!staging)return false;
    context->CopyResource(staging.get(),surface.get());D3D11_MAPPED_SUBRESOURCE data{};
    if(FAILED(context->Map(staging.get(),0,D3D11_MAP_READ,0,&data))){unavailable=true;return false;}
    bytes.resize(size_t(width)*height*4);
    for(int y=0;y<height;++y){auto row=bytes.data()+size_t(y)*width*4;
      memcpy(row,static_cast<BYTE*>(data.pData)+size_t(y)*data.RowPitch,size_t(width)*4);
      if(edit.background==2)for(int x=0;x<width;++x){auto* p=row+4*x;if(p[3]&&p[3]!=255)for(int c=0;c<3;++c)p[c]=BYTE(std::min(255,(255*p[c]+p[3]/2)/p[3]));}
    }
    context->Unmap(staging.get(),0);return true;
  }
  bool paint(HWND hwnd,int width,int height,const RECT& film,const Edit& edit,int frame,PageCache& cpu,bool resizing){
    if(!ensure(hwnd,width,height))return false;
    if(source!=edit.source.get()){
      source=edit.source.get();textures.clear();activeBytes=0;
    }
    if(!source)return false;
    // All GPU sampling stays in the Hwnd target; we upload PDF pages, never a finished CPU canvas.
    const auto project=edit.scene();
    std::vector<LALayer> layers(edit.pages.size());
    std::vector<LAPaint> marks(edit.marks.size());
    const auto count=la_scene(&project,frame,layers.data(),int32_t(layers.size()),marks.data(),int32_t(marks.size()));
    int32_t frameW,frameH;la_frame_size(edit.aspect,edit.uhd,&frameW,&frameH);
    const float x=film.left,y=film.top,w=film.right-film.left,h=film.bottom-film.top,sx=w/frameW,sy=h/frameH;
    if(w<1||h<1)return false;
    const auto filmRect=rect(x,y,w,h);
    bool valid=true;
    target->BeginDraw();
    target->SetTransform(D2D1::Matrix3x2F::Identity());
    target->Clear(color(20/255.f,21/255.f,23/255.f));
    target->PushAxisAlignedClip(filmRect,D2D1_ANTIALIAS_MODE_ALIASED);
    if(offscreen&&edit.background==2){target->Clear(color(0,0,0,0));}
    else if(edit.background==2&&checker){
      checker->SetTransform(D2D1::Matrix3x2F::Translation(x,y));
      target->FillRectangle(filmRect,checker.get());
    }else{
      ink->SetColor(edit.background==1?color(233/255.f,233/255.f,229/255.f):color(26/255.f,28/255.f,32/255.f));
      target->FillRectangle(filmRect,ink.get());
    }
    try {
      const auto base=D2D1::Matrix3x2F::Scale(sx,sy)*D2D1::Matrix3x2F::Translation(x,y);
      std::vector<LAPaint> pagePainting;
      for(int i=0;i<count.layers;++i){
        const auto& item=layers[i];const auto page=item.rect;
        pagePainting.clear();
        for(int j=0;j<count.marks;++j)if(marks[j].page==item.page&&marks[j].kind!=LA_SPOTLIGHT)pagePainting.push_back(marks[j]);
        auto* bitmap=texture(*source,item.page,int(std::ceil(page.w*std::max(sx,sy))),cpu,resizing,pagePainting,edit.extra);
        if(!bitmap){valid=false;break;}
        target->SetTransform(rotation(item.angle,page.x+page.w/2,page.y+page.h/2)*base);
        ink->SetColor(color(0,0,0,std::clamp(item.shadow*80.f,0.f,70.f)/255.f));
        target->FillRectangle(rect(page.x+3,page.y+4,page.w,page.h),ink.get());
        target->DrawBitmap(bitmap,rect(page.x,page.y,page.w,page.h),1.f,D2D1_BITMAP_INTERPOLATION_MODE_LINEAR);
      }
      auto veil=film_veil(cpu,std::span(layers).first(count.layers),std::span(marks).first(count.marks),edit.extra,edit.marks);
      if(valid&&veil.image){const auto& v=*veil.image;
        if(!veilBrush||veilRevision!=v.revision){
          veilBrush.reset();ID2D1Bitmap* image{};auto bp=D2D1::BitmapProperties(D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM,D2D1_ALPHA_MODE_PREMULTIPLIED),96,96);
          if(SUCCEEDED(target->CreateBitmap(D2D1::SizeU(v.w,v.h),v.pixels.data(),4*v.w,bp,&image))){Ref<ID2D1Bitmap> hold(image);ID2D1BitmapBrush* pen{};
            if(SUCCEEDED(target->CreateBitmapBrush(image,D2D1::BitmapBrushProperties(D2D1_EXTEND_MODE_CLAMP,D2D1_EXTEND_MODE_CLAMP,D2D1_BITMAP_INTERPOLATION_MODE_LINEAR),&pen))){veilBrush.reset(pen);veilRevision=v.revision;}}}
        if(!veilBrush)valid=false;else{const auto r=veil.sheet.rect;const float ux=r.w/(v.w-2),uy=r.h/(v.h-2);
          auto map=D2D1::Matrix3x2F::Scale(ux,uy)*D2D1::Matrix3x2F::Translation(r.x-ux,r.y-uy)*rotation(veil.sheet.angle,r.x+r.w/2,r.y+r.h/2)*base;
          target->SetTransform(D2D1::Matrix3x2F::Identity());veilBrush->SetTransform(map);veilBrush->SetOpacity(veil.strength);target->FillRectangle(filmRect,veilBrush.get());}
      }
    }catch(...){valid=false;}
    target->PopAxisAlignedClip();
    if(FAILED(target->EndDraw())){lost();return false;}
    return valid;
  }
};
}
