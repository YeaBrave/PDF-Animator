#include "render.hpp"
#include "localization.hpp"
#include "github_icon.hpp"
#include "update.hpp"
#include "lunasvg.h"
#include "mark_viewport.hpp"
#include "magnetic_track.hpp"
#include "gpu_preview.hpp"
#include "preview_worker.hpp"
#include <commctrl.h>
#include <commdlg.h>
#include <shlobj.h>
#include <shobjidl.h>
#include <shellapi.h>
#include <windowsx.h>
#include <array>
#include <chrono>
#include <cmath>
#include <cwchar>
#include <fstream>
#include <sstream>
#include <optional>
#include <tuple>
#include <thread>
using namespace Gdiplus;

namespace {
bool chinese=false;
const wchar_t* L10(const wchar_t* zh,const wchar_t* en){return chinese?zh:app_locale::text(en);}

void load_language(){
 wchar_t code[24]{};
 if(!GetEnvironmentVariableW(L"PDF_ANIMATOR_LANGUAGE",code,24)){
  DWORD bytes=sizeof(code);RegGetValueW(HKEY_CURRENT_USER,L"Software\\PDFAnimator",L"Language",RRF_RT_REG_SZ,nullptr,code,&bytes);
 }
 int found=0;for(int i=0;i<6;++i)if(!lstrcmpiW(code,app_locale::codes[i]))found=i;
 app_locale::language=found;chinese=found==1;
}
void store_language(int value){
 app_locale::language=std::clamp(value,0,5);chinese=app_locale::language==1;
 if(GetEnvironmentVariableW(L"PDF_ANIMATOR_NO_SETTINGS",nullptr,0)||GetEnvironmentVariableW(L"PDF_ANIMATOR_LANGUAGE",nullptr,0))return;
 const auto code=app_locale::codes[app_locale::language];
 RegSetKeyValueW(HKEY_CURRENT_USER,L"Software\\PDFAnimator",L"Language",REG_SZ,code,DWORD((wcslen(code)+1)*sizeof(wchar_t)));
}
enum Id {openPdf=100,openImages,zoom,materials,preview,preset,aspect,quality,background,highlight,underline,play,timeline,exportId,cancelId,statusId,presetToggle,markColor,styleToggle,opacityId,weightId,timingToggle,liftId,holdId,revealId,saveVideoId,instantFocusId,
  returnCanvas,textValue,firstExtraTool,firstFrameButton=160,removeSelection,fontScaleId,strokeColorId,strokeWeightId,featherId,undoAction,redoAction,languageId,githubId,selectAllAssets,invertAssets,removeAssets,checkUpdates,firstPreset=200,firstMark=300,firstDelete=3500};
constexpr UINT exported=WM_APP+1,progressed=WM_APP+2,previewComposed=WM_APP+3,updateChecked=WM_APP+4;
constexpr UINT_PTR playTimer=1,presetTimer=2,markRasterTimer=91;
template<class T> struct Com {
  T* ptr{};
  ~Com(){if(ptr)ptr->Release();}
  T* operator->()const{return ptr;}
};
struct ClipSpan {int id,a,b;};
enum class Gesture {None,Command,Canvas,Slider,Typing,Retime,Sort};
struct EditSnapshot {
  Edit edit;std::array<LAMark,7> defaults;std::wstring nextText;MarkExtra textDefaults,spotDefaults;int page,mark,segment,tool;bool source;
};
struct State {
  Gesture gesture{Gesture::None};std::optional<EditSnapshot> before;std::vector<EditSnapshot> undo,redo;
  int moveClip{-1},moveX{},insertSlot{-1};bool clipDragging{};int timelineScroll{},pressScroll{},hoverId{-3},hoverSide{},insertFrame{-1},scrollRange{-1},scrollClient{-1};float dragPpf{};
  std::vector<int> dragAssists;

  uint64_t spanStructure{};bool spanValid{};std::vector<ClipSpan> spanCache;
  HWND languageBox{},githubButton{},frameLabel{},allAssets{},invertAssetsButton{},removeAssetsButton{},updateButton{};
  int libraryZoomY{202};
  app_update::Client updater;std::mutex updateLock;app_update::Result updateResult,pendingUpdate;bool updateComplete{};
  HWND window{},pages{},view{},seek{},trackTip{},status{},import{},images{},zoomSlider{},presetBox{},aspectBox{},qualityBox{},bgBox{},markHigh{},markLine{},transport{},exportButton{},cancel{},inspector{},styleButton{},colorButton{},opacity{},weight{},timingButton{},lift{},hold{},reveal{},saveVideo{},instantFocus{};
  HWND canvasReturn{},textInput{};std::array<HWND,5> extraTools{};
  bool sourceView{},syncingText{},binMoving{};int dragSource{-1};POINT binStart{};
  std::wstring nextText;MarkExtra nextTextStyle{},nextSpotStyle{};HWND firstFrameControl{},deleteMark{},fontScale{},strokeColor{},strokeWeight{},feather{};
  std::array<HWND,7> propLabels{};
  int edgeOriginal{},edgeRawLift{};bool edgeChanged{};
  int dragMark{-1},selectedSegment{-3},edgeSegment{-3},edgeSide{},edgeX{},edgeTotal{},edgeStart{},edgeEnd{},edgeLift{},edgeHold{},edgePrev{};
  LARect originalRect{};MarkExtra originalExtra{};mark_viewport::Point originalPoint{};


  std::array<HWND,13> presetCards{};
  HWND hoveredPreset{};
  std::chrono::steady_clock::time_point presetStart{};
  std::vector<std::pair<HWND,HWND>> markRows;
  int revealedSegment{-3};int selectedMark{-1},inspectorScroll{},inspectorContent{},inspectorHeight{};
  int inspectorPage{-1},inspectorMark{-1},inspectorTool{-2};
  bool showPresets{},showStyle{},showTiming{},exportFinished{};
  int presetLabelY{},marksLabelY{},noMarksY{},styleLabelY{},opacityLabelY{},weightLabelY{},liftLabelY{},holdLabelY{};
  int outputY{},resultY{};
  std::array<LAMark,7> nextStyle=[](){std::array<LAMark,7> a{};const uint32_t c[]={0xffe14cff,0xef4444ff,0xf26748ff,0xf26748ff,0x24352aff,0x000000ff,0xe3513dff};for(int i=0;i<7;++i)a[i]={0,0,90,90,i,{},c[i],i==0?.38f:i==1?.85f:i==5?.52f:1.f,3.f};return a;}();
  HFONT font{};
  Edit edit;
  PageCache previews,thumbs;
  int page{},frame{},tool{-1},offset{},thumbWidth{118},left{285},right{328};
  bool playing{},drawing{},exporting{},splitLeft{},splitRight{};
  bool resizingWindow{},previewDirty{true};
  int previewFrame{-1};
  bool compositionIsProxy{};
  std::unique_ptr<Bitmap> canvasBuffer,checkerTile;
  std::shared_ptr<Bitmap> compositionBuffer;
  std::shared_ptr<const Edit> previewSnapshot;
  native_preview::SoftwarePreview softwarePreview;
  native_preview::SoftwarePreview::Sample lastPreviewRequest{};
  std::unique_ptr<Bitmap> timelineFace,timelineBuffer;
  int timelineFrames{1},positionSent{-1},rangeSent{-1};
  bool timelineDirty{true},timelineScrubbing{};
  HWND styleSlider{};
  int styleLensFrame{-1};
  uint64_t styleLensToken{};
  std::shared_ptr<Bitmap> styleLensBuffer;
  LARect styleLensCrop{};
  native_preview::Preview gpuPreview;
  bool allowGpuPreview{true};
  std::chrono::steady_clock::time_point playStarted{};
  int firstFrame{};
  mark_viewport::View markingView;
  mark_viewport::Point markAnchor{},markEnd{},panAnchor{};
  int previousFrame{};
  int markingPage{-1},markingRasterWidth{};
  const Source* markingSource{};
  bool panning{},refinePending{};
  std::unique_ptr<Bitmap> markingBitmap;
  std::thread worker;
  std::atomic_bool cancelled{false};
  int progress{};
  std::mutex resultLock;
  std::wstring result;
  fs::path resultPath;
};
EditSnapshot snapshot(const State& s){return {s.edit,s.nextStyle,s.nextText,s.nextTextStyle,s.nextSpotStyle,s.page,s.selectedMark,s.selectedSegment,s.tool,s.sourceView};}
bool equal_mark(const LAMark& a,const LAMark& b){
  return a.page==b.page&&a.start==b.start&&a.lift==b.lift&&a.hold==b.hold&&a.kind==b.kind&&a.color==b.color&&a.opacity==b.opacity&&a.thickness==b.thickness
    &&a.rect.x==b.rect.x&&a.rect.y==b.rect.y&&a.rect.w==b.rect.w&&a.rect.h==b.rect.h;
}
bool same_model(const State& s,const EditSnapshot& b){
 const auto& a=s.edit;const auto& e=b.edit;
 return a.source==e.source&&a.pages==e.pages&&a.removedPages==e.removedPages&&a.extra==e.extra&&a.nextNumber==e.nextNumber&&a.preset==e.preset&&a.aspect==e.aspect&&a.uhd==e.uhd&&a.background==e.background&&a.introFrames==e.introFrames&&a.outroFrames==e.outroFrames
  &&std::equal(a.marks.begin(),a.marks.end(),e.marks.begin(),e.marks.end(),equal_mark)&&std::equal(s.nextStyle.begin(),s.nextStyle.end(),b.defaults.begin(),equal_mark)&&s.nextText==b.nextText&&s.nextTextStyle==b.textDefaults&&s.nextSpotStyle==b.spotDefaults;
}
void end_edit(State& s,Gesture only=Gesture::None){
 if(!s.before||(only!=Gesture::None&&s.gesture!=only))return;
 if(!same_model(s,*s.before)){if(s.undo.size()==64)s.undo.erase(s.undo.begin());s.undo.push_back(std::move(*s.before));s.redo.clear();}
 s.before.reset();s.gesture=Gesture::None;
}
void begin_edit(State& s,Gesture g){if(s.before&&s.gesture==g)return;end_edit(s);s.before=snapshot(s);s.gesture=g;}
struct OneEdit{State& s;bool own;explicit OneEdit(State& a,Gesture g=Gesture::Command):s(a),own(!a.before||a.gesture!=g){if(own)begin_edit(a,g);}~OneEdit(){if(own)end_edit(s);}};
const LAMark* shared_spot(const State& s){for(const auto& m:s.edit.marks)if(m.page==s.page&&m.kind==LA_SPOTLIGHT)return &m;return nullptr;}
LAMark marking_template(const State& s,int tool){auto mark=s.nextStyle.at(tool);if(tool==LA_SPOTLIGHT)if(auto* first=shared_spot(s)){mark.color=first->color;mark.opacity=first->opacity;}return mark;}
void insert_mark(State& s,LAMark mark,MarkExtra meta={}){
  s.edit.extra.resize(s.edit.marks.size());s.selectedMark=int(s.edit.marks.size());s.edit.extra.push_back(std::move(meta));s.edit.marks.push_back(mark);
}

LAMark* active_mark(State& s){
  if(s.selectedMark<0||size_t(s.selectedMark)>=s.edit.marks.size()||s.edit.marks[s.selectedMark].page!=s.page)return nullptr;
  return &s.edit.marks[s.selectedMark];
}
LAMark* styled_mark(State& s){if(auto* m=active_mark(s);m&&(s.tool<0||s.tool==m->kind))return m;return s.tool>=0?&s.nextStyle[s.tool]:nullptr;}
const LAMark* shade_style(State& s){auto* m=styled_mark(s);if(m&&m->kind==LA_SPOTLIGHT)if(const auto* first=shared_spot(s))return first;return m;}
void set_mark_tint(State& s,uint32_t color){
  if(auto* m=styled_mark(s)){m->color=color;s.nextStyle[m->kind].color=color;if(m->kind==LA_SPOTLIGHT)for(auto& other:s.edit.marks)if(other.page==s.page&&other.kind==LA_SPOTLIGHT)other.color=color;}
}
void set_mark_opacity(State& s,float alpha){
  if(auto* m=styled_mark(s)){m->opacity=alpha;s.nextStyle[m->kind].opacity=alpha;if(m->kind==LA_SPOTLIGHT)for(auto& other:s.edit.marks)if(other.page==s.page&&other.kind==LA_SPOTLIGHT)other.opacity=alpha;}
}
MarkExtra* style_meta(State& s){
  if(active_mark(s)&&styled_mark(s)==active_mark(s)){s.edit.extra.resize(s.edit.marks.size());return &s.edit.extra[s.selectedMark];}
  if(s.tool==LA_TEXT)return &s.nextTextStyle;if(s.tool==LA_SPOTLIGHT)return &s.nextSpotStyle;return nullptr;
}
bool mark_selected(State& s){return active_mark(s)&&styled_mark(s)==active_mark(s);}
void captions(State& s);
void stop_play(State&);void cancel_mark_drag(State&);void end_style_focus(State&);void close_mark_view(State&);void synchronize(State&,bool=true);bool page_is_selected(const State&);void set_status(State&,const std::wstring&);
std::vector<int> library_pages(const Edit& edit){
 std::vector<int> result;if(!edit.source)return result;
 for(int i=0;i<int(edit.source->ratios.size());++i)if(std::find(edit.removedPages.begin(),edit.removedPages.end(),i)==edit.removedPages.end())result.push_back(i);
 return result;
}
void update_caption(State& s){
 // The version is drawn as a fixed label; this control only starts a check.
 const auto title=app_locale::text(s.updater.running()?L"Checking updates…":L"Check updates");
 SetWindowTextW(s.updateButton,title);EnableWindow(s.updateButton,!s.updater.running());
}
void check_updates(State& s){
 if(s.updater.running())return;
 if(!s.updater.start([&s](app_update::Result result){{std::lock_guard guard(s.updateLock);s.pendingUpdate=std::move(result);}PostMessageW(s.window,updateChecked,0,0);}))s.updateComplete=true;
 update_caption(s);
}
void remove_assets(State& s,const std::vector<int>& ids,bool confirm=true){
 if(ids.empty()||!s.edit.source||s.exporting)return;
 if(confirm&&ids.size()>1&&MessageBoxW(s.window,app_locale::text(L"Remove the selected assets and their annotations? You can undo this action."),app_locale::text(L"Remove assets"),MB_YESNO|MB_ICONQUESTION)!=IDYES)return;
 OneEdit operation(s);stop_play(s);cancel_mark_drag(s);end_style_focus(s);
 s.edit.extra.resize(s.edit.marks.size());
 const auto removed=[&](int page){return std::find(ids.begin(),ids.end(),page)!=ids.end();};
 for(size_t i=s.edit.marks.size();i-->0;)if(removed(s.edit.marks[i].page)){s.edit.marks.erase(s.edit.marks.begin()+i);s.edit.extra.erase(s.edit.extra.begin()+i);}
 std::erase_if(s.edit.pages,removed);
 for(int id:ids)if(id>=0&&id<int(s.edit.source->ratios.size())&&std::find(s.edit.removedPages.begin(),s.edit.removedPages.end(),id)==s.edit.removedPages.end())s.edit.removedPages.push_back(id);
 std::sort(s.edit.removedPages.begin(),s.edit.removedPages.end());
 auto remaining=library_pages(s.edit);s.selectedMark=-1;s.selectedSegment=-3;s.tool=-1;
 if(removed(s.page)||remaining.empty()){s.page=remaining.empty()?0:remaining.front();close_mark_view(s);s.markingBitmap.reset();s.markingPage=-1;s.markingSource=nullptr;}
 s.offset=0;s.previews.reset();s.previewSnapshot.reset();s.compositionBuffer.reset();synchronize(s);
}
void select_assets(State& s,bool invert){
 if(s.exporting||!s.edit.source)return;OneEdit operation(s);stop_play(s);cancel_mark_drag(s);end_style_focus(s);
 auto visible=library_pages(s.edit);std::vector<int32_t> next;
 if(!invert)for(int page:s.edit.pages)if(std::find(visible.begin(),visible.end(),page)!=visible.end()&&std::find(next.begin(),next.end(),page)==next.end())next.push_back(page);
 for(int page:visible)if(invert?std::find(s.edit.pages.begin(),s.edit.pages.end(),page)==s.edit.pages.end():std::find(next.begin(),next.end(),page)==next.end())next.push_back(page);
 if(next.size()>15){next.resize(15);set_status(s,app_locale::text(L"A preset arranges at most 15 pages; the first 15 were kept."));}
 s.edit.pages=std::move(next);if(s.edit.pages.empty()){s.compositionBuffer.reset();s.previewFrame=-1;}if(!page_is_selected(s)){close_mark_view(s);s.selectedMark=-1;s.selectedSegment=-3;}synchronize(s);
}


void remember_style(State& s,const LAMark& mark){auto& next=s.nextStyle[mark.kind];next.color=mark.color;next.opacity=mark.opacity;next.thickness=mark.thickness;}
void sync_inspector(State& s);
void layout_inspector(State& s,int width,int height);
const wchar_t* mark_name(int kind){const wchar_t* zh[]={L"高亮",L"下划线",L"选框",L"箭头",L"文字",L"聚光灯",L"序号"};const wchar_t* en[]={L"Highlight",L"Underline",L"Box",L"Arrow",L"Text",L"Spotlight",L"Number"};return L10(zh[std::clamp(kind,0,6)],en[std::clamp(kind,0,6)]);}
std::wstring page_name(int index){
 int n=index+1;if(!chinese)return std::wstring(app_locale::text(L"Page"))+L" "+std::to_wstring(n);const wchar_t* d=L"零一二三四五六七八九";std::wstring num;
 if(n>=1&&n<10)num+=d[n];else if(n<100&&n>=10){if(n>=20)num+=d[n/10];num+=L"十";if(n%10)num+=d[n%10];}else num=std::to_wstring(n);
 return L"第"+num+L"页";
}
std::wstring effect_title(int kind){return chinese?std::wstring(mark_name(kind))+L"效果":std::wstring(mark_name(kind));}
HFONT make_font(HWND w){const UINT dpi=GetDpiForWindow(w);return CreateFontW(-MulDiv(11,dpi?dpi:96,72),0,0,0,FW_NORMAL,FALSE,FALSE,FALSE,DEFAULT_CHARSET,0,0,CLEARTYPE_QUALITY,0,app_locale::font());}
std::wstring text_from_utf8(const char* src){
  const int length=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,src,-1,nullptr,0);
  if(length<=0)return L"";
  std::wstring text(length,L'\0');MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,src,-1,text.data(),length);
  text.pop_back();return text;
}
void set_status(State& s,const std::wstring& value){SetWindowTextW(s.status,app_locale::message(value).c_str());}
int duration(const State& s){
  if(!s.edit.source||s.edit.pages.empty())return 1;
  const auto scene=s.edit.scene();return std::max(1,la_duration(&scene));
}
bool page_is_selected(const State& s);
void align_canvas_tools(State& s,int middle,int width);
void check_span_structure(State& s){
  // Pointer movement, draw/zoom and hover do not change the schedule.
  uint64_t sig=0xcbf29ce484222325ull;const auto add=[&](int v){sig^=uint32_t(v);sig*=0x100000001b3ull;};
  add(s.edit.preset);add(s.edit.introFrames);add(s.edit.outroFrames);add(s.edit.pages.size());for(int page:s.edit.pages)add(page);
  add(s.edit.marks.size());for(const auto& m:s.edit.marks){add(m.page);add(m.kind);add(m.start);add(m.lift);add(m.hold);const auto r=m.rect;add(std::isfinite(r.x+r.y+r.w+r.h)&&r.w>0&&r.h>0&&r.x>=0&&r.y>=0&&r.x+r.w<=1.0001f&&r.y+r.h<=1.0001f);}
  if(sig!=s.spanStructure){s.spanValid=false;s.spanStructure=sig;}
}
const std::vector<ClipSpan>& clip_spans(State&);
void scroll_info(State&);void reveal_clip(State&,int);
void synchronize(State& s,bool controls){
  if(s.instantFocus)SendMessageW(s.instantFocus,BM_SETCHECK,s.edit.instantFocus?BST_CHECKED:BST_UNCHECKED,0);
  if(controls){
    check_span_structure(s);s.previewDirty=true;s.timelineDirty=true;s.timelineFrames=duration(s);
    if(s.previewSnapshot&&s.previewSnapshot->source!=s.edit.source)s.compositionBuffer.reset();
    s.previewSnapshot.reset();
  }
  s.frame=std::clamp(s.frame,0,s.timelineFrames-1);
  if(s.rangeSent!=s.timelineFrames){
    SendMessageW(s.seek,TBM_SETRANGEMAX,FALSE,s.timelineFrames-1);s.rangeSent=s.timelineFrames;
  }
  const bool changed=s.positionSent!=s.frame;
  if(changed){s.positionSent=s.frame;SendMessageW(s.seek,TBM_SETPOS,FALSE,s.frame);}
  if(controls||s.timelineDirty)scroll_info(s);
  if(controls||changed||s.timelineDirty)InvalidateRect(s.seek,nullptr,FALSE);
  if(!controls){if(changed||s.previewDirty)InvalidateRect(s.view,nullptr,FALSE);return;}
  EnableWindow(s.exportButton,s.edit.source&&!s.edit.pages.empty()&&!s.exporting);
  for(HWND window:{s.seek,s.transport})EnableWindow(window,s.edit.source&&!s.edit.pages.empty());
  for(HWND window:{s.qualityBox,s.bgBox,s.aspectBox})EnableWindow(window,s.edit.source!=nullptr);
  const auto available=library_pages(s.edit);
  EnableWindow(s.allAssets,!s.exporting&&!available.empty());EnableWindow(s.invertAssetsButton,!s.exporting&&!available.empty());EnableWindow(s.removeAssetsButton,!s.exporting&&!s.edit.pages.empty());
  captions(s);
  RECT shell{};GetClientRect(s.window,&shell);
  align_canvas_tools(s,s.left+13,shell.right-s.left-s.right-26);
  sync_inspector(s);
  if(s.selectedSegment!=s.revealedSegment&&s.edgeSegment==-3&&s.moveClip<0){s.revealedSegment=s.selectedSegment;if(s.selectedSegment>=0)reveal_clip(s,s.selectedSegment);}
  for(HWND window:{s.markHigh,s.markLine})EnableWindow(window,!s.edit.pages.empty());
  InvalidateRect(s.markHigh,nullptr,FALSE);InvalidateRect(s.markLine,nullptr,FALSE);
  InvalidateRect(s.view,nullptr,FALSE);InvalidateRect(s.pages,nullptr,FALSE);
}
void stop_play(State& s){
  if(!s.playing)return;
  s.playing=false;KillTimer(s.window,playTimer);SetWindowTextW(s.transport,L10(L"播放",L"Play"));
  s.previewDirty=true;
}
bool page_is_selected(const State& s){
  return s.edit.source&&std::find(s.edit.pages.begin(),s.edit.pages.end(),s.page)!=s.edit.pages.end();
}
void cancel_mark_drag(State& s){
  if(s.dragMark>=0&&size_t(s.dragMark)<s.edit.marks.size()){
    s.edit.marks[s.dragMark].rect=s.originalRect;s.edit.extra[s.dragMark]=s.originalExtra;s.dragMark=-1;s.previewSnapshot.reset();s.previewDirty=true;
  }
  s.drawing=false;s.panning=false;
  if(GetCapture()==s.view)ReleaseCapture();
}
void fit_mark_view(State& s){
  cancel_mark_drag(s);s.markingView={};s.refinePending=false;KillTimer(s.view,markRasterTimer);
  InvalidateRect(s.view,nullptr,FALSE);
}
void end_style_focus(State& s){
  if(!s.styleSlider)return;
  s.styleSlider=nullptr;s.styleLensFrame=-1;++s.styleLensToken;s.styleLensBuffer.reset();s.previewDirty=true;
  InvalidateRect(s.view,nullptr,FALSE);
}
void close_mark_view(State& s){
  end_style_focus(s);
  s.sourceView=false;s.tool=-1;
  fit_mark_view(s);
}
LARect viewport_box(HWND hwnd){
  RECT client{};GetClientRect(hwnd,&client);
  return {12,38,float(std::max<LONG>(1,client.right-24)),float(std::max<LONG>(1,client.bottom-68))};
}
float source_ratio(const State& s){return s.edit.source->ratios.at(s.page);}
void update_marking_raster(State& s,const LARect& sheet){
  if(s.markingPage!=s.page||s.markingSource!=s.edit.source.get()){
    s.markingBitmap.reset();s.markingRasterWidth=0;s.markingPage=s.page;s.markingSource=s.edit.source.get();
  }
  // A per-monitor aware client rect already uses physical pixels; allow sharp resampling.
  const auto next=std::clamp(int(std::ceil(sheet.w*1.2f/128.f))*128,128,4096);
  if(!s.markingBitmap||(!s.panning&&!s.drawing&&!s.refinePending&&next>s.markingRasterWidth)){
    s.markingBitmap=s.edit.source->raster(s.page,next);
    s.markingRasterWidth=next;
  }
}
void enter_source(State& s,int page,int index){
  if(!s.edit.source||page<0||size_t(page)>=s.edit.source->ratios.size())return;
  stop_play(s);const bool refit=!s.sourceView||s.page!=page;
  if(!s.sourceView)s.previousFrame=s.frame;
  if(refit)fit_mark_view(s);else cancel_mark_drag(s);
  s.page=page;s.sourceView=true;s.selectedMark=index;
}
int composited_page(State& s){
  if(s.edit.pages.empty())return -1;
  if(s.selectedSegment>=0&&s.selectedSegment==s.selectedMark&&active_mark(s))return active_mark(s)->page;
  auto model=s.edit.scene();
  for(const auto& clip:clip_spans(s))if(clip.id>=0&&s.frame>=clip.a&&s.frame<clip.b)return s.edit.marks[clip.id].page;
  std::vector<LALayer> layers(s.edit.pages.size());auto scene=la_scene(&model,s.frame,layers.data(),int(layers.size()),nullptr,0);
  return scene.layers?layers[scene.layers-1].page:s.edit.pages.front();
}
void set_mark_tool(State& s,int mode){
  if(!s.edit.source||s.edit.pages.empty())return;
  if(s.sourceView&&s.tool==mode){close_mark_view(s);return;}
  const int page=s.sourceView?s.page:composited_page(s);
  const int index=(s.selectedMark>=0&&s.page==page&&active_mark(s)&&active_mark(s)->kind==mode)?s.selectedMark:-1;
  enter_source(s,page,index);s.tool=mode;
  if(mode==LA_TEXT&&s.nextText.empty())s.nextText=L10(L"文字",L"Text");
  SetFocus(s.view);InvalidateRect(s.view,nullptr,FALSE);
}

void undo_redo(State& s,bool redo){
  end_edit(s);auto& src=redo?s.redo:s.undo;auto& dest=redo?s.undo:s.redo;if(src.empty()||s.exporting)return;
  stop_play(s);cancel_mark_drag(s);end_style_focus(s);auto v=std::move(src.back());src.pop_back();dest.push_back(snapshot(s));
  const bool changedSource=s.edit.source!=v.edit.source,changedPage=s.page!=v.page;
  s.edit=std::move(v.edit);s.nextStyle=v.defaults;s.nextText=std::move(v.nextText);s.nextTextStyle=std::move(v.textDefaults);s.nextSpotStyle=std::move(v.spotDefaults);
  s.page=v.page;s.selectedMark=v.mark;s.selectedSegment=v.segment;s.tool=v.tool;s.sourceView=v.source&&s.edit.source;s.spanValid=false;
  if(changedSource||changedPage){fit_mark_view(s);s.markingBitmap.reset();s.markingSource=nullptr;}
  if(changedSource){s.previews.reset();s.thumbs.reset();s.compositionBuffer.reset();}
  synchronize(s);
}
bool shortcut(State& s,HWND focus,WPARAM key,bool ctrl,bool shift,bool alt){
  wchar_t cls[48]{};if(focus)GetClassNameW(focus,cls,48);
  if(alt||!lstrcmpiW(cls,L"Edit")||!lstrcmpiW(cls,L"ComboLBox"))return false;
  if(ctrl&&(key==L'Z'||key==L'Y')){undo_redo(s,key==L'Y'||shift);return true;}
  if(!ctrl&&(key==VK_DELETE||key==VK_BACK)){
    if((s.selectedSegment==-1||s.selectedSegment==-2)||(!active_mark(s)&&s.selectedSegment<0))return false;
    SendMessageW(s.window,WM_COMMAND,removeSelection,0);return true;
  }return false;
}
void schedule_mark_raster(State& s){
  s.refinePending=SetTimer(s.view,markRasterTimer,120,nullptr)!=0;
  InvalidateRect(s.view,nullptr,FALSE);
}
void start_pause(State& s){
  if(s.playing){stop_play(s);return;}
  if(!s.edit.source||s.edit.pages.empty())return;
  close_mark_view(s);s.selectedMark=-1;s.selectedSegment=-3;
  if(s.frame==duration(s)-1)s.frame=0;
  s.playing=true;s.firstFrame=s.frame;s.playStarted=std::chrono::steady_clock::now();SetTimer(s.window,playTimer,16,nullptr);
  SetWindowTextW(s.transport,L10(L"暂停",L"Pause"));synchronize(s);
}
HWND control(State& s,const wchar_t* type,const wchar_t* caption,DWORD style,int id,HWND parent=nullptr){
  const auto h=CreateWindowExW(0,type,caption,WS_CHILD|WS_VISIBLE|style,0,0,0,0,parent?parent:s.window,
    reinterpret_cast<HMENU>(INT_PTR(id)),GetModuleHandleW(nullptr),nullptr);
  if(h)SendMessageW(h,WM_SETFONT,reinterpret_cast<WPARAM>(s.font),FALSE);
  return h;
}
void combo(HWND handle,const wchar_t* value){SendMessageW(handle,CB_ADDSTRING,0,reinterpret_cast<LPARAM>(value));}
constexpr const wchar_t* aspectNames[]{L"16:9",L"9:16",L"4:3",L"3:4"};
void refresh_aspects(State& s){
  SendMessageW(s.aspectBox,CB_RESETCONTENT,0,0);
  for(int i=0;i<4;++i){
    int32_t w,h;la_frame_size(i,s.edit.uhd,&w,&h);
    const auto label=std::wstring(aspectNames[i])+L"   ·   "+std::to_wstring(w)+L" × "+std::to_wstring(h);
    combo(s.aspectBox,label.c_str());
  }
  SendMessageW(s.aspectBox,CB_SETCURSEL,s.edit.aspect,0);SendMessageW(s.aspectBox,CB_SETDROPPEDWIDTH,196,0);
}
void move_control(HWND hwnd,int x,int y,int width,int height){
  if(!hwnd)return;
  width=std::max(1,width);height=std::max(1,height);
  RECT r{};GetWindowRect(hwnd,&r);MapWindowPoints(nullptr,GetParent(hwnd),reinterpret_cast<POINT*>(&r),2);
  // A closed combo reports its collapsed height, not the requested drop-list height.
  wchar_t cls[20]{};GetClassNameW(hwnd,cls,20);
  if(r.left==x&&r.top==y&&r.right-r.left==width&&(r.bottom-r.top==height||!lstrcmpiW(cls,L"ComboBox")))return;
  SetWindowPos(hwnd,nullptr,x,y,width,height,SWP_NOACTIVATE|SWP_NOZORDER|SWP_NOCOPYBITS|SWP_DEFERERASE);
}
void visible(HWND hwnd,bool show){
  if(!!(GetWindowLongPtrW(hwnd,GWL_STYLE)&WS_VISIBLE)!=show)ShowWindow(hwnd,show?SW_SHOWNA:SW_HIDE);
}
void captions(State& s){
  auto* mark=styled_mark(s);
  const auto set=[](HWND w,std::wstring val){wchar_t old[100]{};GetWindowTextW(w,old,100);if(val!=old)SetWindowTextW(w,val.c_str());};
  const bool endcap=s.selectedSegment==-1||s.selectedSegment==-2;
  if(endcap&&s.edit.source){auto sc=s.edit.scene();auto k=sc;k.mark_count=0;int span=s.selectedSegment==-1?la_intro(&sc):la_duration(&k)-la_intro(&k);wchar_t time[55];
    swprintf(time,55,L"%ls %.2fs",s.selectedSegment==-1?L10(L"入场",L"Intro"):L10(L"离场",L"Exit"),span/60.);set(s.propLabels[5],time);
  }else if(mark){wchar_t line[52];swprintf(line,52,L"%ls %.2fs",L10(L"运镜",L"Move"),mark->lift/60.);set(s.propLabels[5],line);swprintf(line,52,L"%ls %.2fs",L10(L"停留",L"Hold"),mark->hold/60.);set(s.propLabels[6],line);}
  if(!mark)return;
  set(s.propLabels[0],std::wstring(L10(L"不透明度 ",L"Opacity "))+std::to_wstring(std::lround(shade_style(s)->opacity*100))+L"%");
  wchar_t weight[48]{};swprintf(weight,48,L10(L"粗细 %.1f%%",L"Weight %.1f%%"),mark->thickness/10.);set(s.propLabels[1],weight);
  if(auto* m=style_meta(s)){
    set(s.propLabels[2],std::wstring(L10(L"字号 ",L"Size "))+std::to_wstring(std::lround(m->fontScale*100))+L"%");
    swprintf(weight,48,L10(L"描边 %.1f%%",L"Stroke %.1f%%"),m->strokeWidth/10.);set(s.propLabels[3],weight);
    swprintf(weight,48,L10(L"羽化 %.1f%%",L"Feather %.1f%%"),m->feather/10.);set(s.propLabels[4],weight);
  }
}
void align_canvas_tools(State& s,int middle,int width){
  if(!s.strokeWeight||!s.seek)return;RECT box{};GetClientRect(s.window,&box);
  const int left=middle+8,right=middle+width-8,limit=std::max(1,right-left);int y=82;
  const HDC dc=GetDC(s.window);const auto previous=SelectObject(dc,s.font);
  const auto label_width=[&](const wchar_t* value){SIZE size{};GetTextExtentPoint32W(dc,value,int(wcslen(value)),&size);return int(size.cx);};
  const auto widest=[&](const wchar_t* english){int w=label_width(english);for(const auto& row:app_locale::entries)if(std::wstring_view(row.english)==english)for(auto text:row.translated)w=std::max(w,label_width(text));return w;};
  const int labelW=std::min(limit/3,std::max(55,widest(L"Aspect ratio")+5));
  move_control(s.frameLabel,left,y+1,labelW,28);
  move_control(s.aspectBox,left+labelW+10,y,std::min(245,std::max(80,limit-labelW-10)),200);
  y+=40;
  std::vector<HWND> toolbar{s.markHigh,s.markLine};for(HWND h:s.extraTools)toolbar.push_back(h);
  if(s.sourceView)toolbar.push_back(s.canvasReturn);visible(s.canvasReturn,s.sourceView);
  const wchar_t* toolKeys[]{L"Highlight",L"Underline",L"Box",L"Arrow",L"Text",L"Spotlight",L"Number",L"Preview"};
  int x=left;size_t toolIndex=0;
  for(auto h:toolbar){int w=std::min(limit,std::max(64,widest(toolKeys[toolIndex++])+24));
    if(x>left&&x+w>right){x=left;y+=34;}move_control(h,x,y,w,29);x+=w+6;
  }
  y+=39;const int propertyStart=y;x=left;auto* style=styled_mark(s);const bool active=s.sourceView&&style;
  const bool text=active&&style->kind==LA_TEXT,spot=active&&style->kind==LA_SPOTLIGHT,weight=active&&style->kind>=1&&style->kind<=3;
  bool properties=false;
  auto place=[&](HWND h,bool show,int w,HWND label=nullptr){
    visible(h,show);if(label)visible(label,show);if(!show)return;properties=true;
    int labelW=0;if(label){wchar_t text[128]{};GetWindowTextW(label,text,128);labelW=label_width(text)+8;w=std::max(w,labelW+53);}
    w=std::min(w,limit);if(x>left&&x+w>right){x=left;y+=32;}
    if(label){labelW=std::min(labelW,w-40);move_control(label,x,y,labelW,26);x+=labelW;w-=labelW;}
    move_control(h,x,y+(label?2:0),w,label?23:26);x+=w+7;
  };
  place(s.colorButton,active,98);place(s.opacity,active,156,s.propLabels[0]);place(s.weight,weight,145,s.propLabels[1]);
  place(s.feather,spot,146,s.propLabels[4]);place(s.textInput,text,170);place(s.fontScale,text,145,s.propLabels[2]);
  place(s.strokeColor,text,98);place(s.strokeWeight,text,146,s.propLabels[3]);place(s.deleteMark,active&&mark_selected(s),std::max(68,widest(L"Delete")+20));
  const bool cap=s.selectedSegment==-1||s.selectedSegment==-2;
  place(s.lift,(active||cap)&&s.edit.source,154,s.propLabels[5]);place(s.hold,active&&!cap,149,s.propLabels[6]);
  place(s.instantFocus,s.edit.source!=nullptr,208);
  if(properties)y+=33;
  if(s.sourceView){
    // Keep the source viewport fixed while switching tools; long translations wrap within the reserved inspector band.
    std::vector<int> groups{98,std::max(156,widest(L"Opacity ")+104),std::max(146,widest(L"Feather %.1f%%")+90),170,std::max(145,widest(L"Size ")+104),98,std::max(146,widest(L"Stroke %.1f%%")+90),std::max(68,widest(L"Delete")+20),154,149};
    int rows=1,used=0;for(int w:groups){w=std::min(w,limit);if(used&&used+w>limit){++rows;used=0;}used+=w+7;}y=std::max(y,propertyStart+32*rows);
  }
  for(auto h:{s.styleButton,s.timingButton})visible(h,false);
  SelectObject(dc,previous);ReleaseDC(s.window,dc);
  move_control(s.view,middle+5,y+4,width-10,std::max(35,int(box.bottom)-y-143));
}

std::vector<int> current_marks(const State& s){
  std::vector<int> indices;
  for(size_t i=0;i<s.edit.marks.size();++i)if(s.edit.marks[i].page==s.page)indices.push_back(int(i));
  return indices;
}
void layout_inspector_body(State& s){
  RECT rect{};GetClientRect(s.inspector,&rect);const int w=std::max(1L,rect.right-22);
  const bool ready=bool(s.edit.source);
  int y=10;
  std::vector<std::pair<HWND,RECT>> moves;
  const auto put=[&](HWND hwnd,bool show,int x,int width,int height){
    visible(hwnd,show);if(show)moves.push_back({hwnd,{x,y,width,height}});
  };
  const auto line=[&](bool show,int height){const int pos=show?y:0;if(show)y+=height;return pos;};
  s.presetLabelY=line(ready,24);
  put(s.presetBox,ready,10,w,31);if(ready)y+=36;
  for(size_t i=0;i<s.presetCards.size();++i){
    put(s.presetCards[i],ready&&s.showPresets,10+int(i%2)*((w+4)/2),i%2?w/2-2:(w-4)/2,78);
    if(ready&&s.showPresets&&(i%2||i+1==s.presetCards.size()))y+=83;
  }
  y+=12;const auto ids=current_marks(s);s.marksLabelY=line(ready,25);s.noMarksY=line(ready&&ids.empty(),34);
  for(size_t j=0;j<s.markRows.size();++j){bool show=ready&&j<ids.size();put(s.markRows[j].first,show,10,w-64,29);put(s.markRows[j].second,show,10+w-60,60,29);if(show)y+=34;}
  s.styleLabelY=s.opacityLabelY=s.weightLabelY=s.liftLabelY=s.holdLabelY=0;
  s.inspectorContent=y+6;s.inspectorHeight=rect.bottom;
  const bool hadScrollbar=(GetWindowLongPtrW(s.inspector,GWL_STYLE)&WS_VSCROLL)!=0;
  const bool needsScrollbar=s.inspectorContent>s.inspectorHeight;
  if(hadScrollbar!=needsScrollbar&&ShowScrollBar(s.inspector,SB_VERT,needsScrollbar)){
    RECT updated{};GetClientRect(s.inspector,&updated);
    if(updated.right!=rect.right){layout_inspector_body(s);return;}
  }
  s.inspectorScroll=std::clamp(s.inspectorScroll,0,std::max(0,s.inspectorContent-s.inspectorHeight));
  SCROLLINFO info{sizeof(info),SIF_PAGE|SIF_RANGE|SIF_POS,0,s.inspectorContent-1,UINT(s.inspectorHeight),s.inspectorScroll};
  SetScrollInfo(s.inspector,SB_VERT,&info,TRUE);
  for(const auto& [hwnd,r]:moves)move_control(hwnd,r.left,r.top-s.inspectorScroll,r.right,r.bottom);
  InvalidateRect(s.inspector,nullptr,FALSE);
}
void layout_inspector(State& s,int width,int height){
  if(!s.inspector)return;
  const int x=width-s.right+22,w=s.right-41;
  const bool result=s.exportFinished&&!s.exporting,actions=result&&!s.resultPath.empty();
  s.resultY=height-17-(result?(actions?111:73):0);
  s.outputY=s.resultY-216-(s.exporting?34:0);
  move_control(s.inspector,x-6,108,w+8,s.outputY-114);
  move_control(s.qualityBox,x,s.outputY+49,w,95);
  move_control(s.bgBox,x,s.outputY+100,w,125);
  visible(s.cancel,s.exporting);move_control(s.cancel,x,s.outputY+203,w,32);
  move_control(s.exportButton,x,s.outputY+170,w,37);
  visible(s.status,result);move_control(s.status,x,s.resultY+33,w,38);
  visible(s.reveal,actions);move_control(s.reveal,x,s.resultY+73,w-(w/3)-4,32);
  visible(s.saveVideo,actions);move_control(s.saveVideo,x+w-w/3,s.resultY+73,w/3,32);
  layout_inspector_body(s);
}
void sync_inspector(State& s){
  const bool follow=s.inspectorPage!=s.page||s.inspectorMark!=s.selectedMark;
  if(follow||s.inspectorTool!=s.tool){
    if(s.inspectorPage!=s.page)s.inspectorScroll=0;
    s.inspectorPage=s.page;s.inspectorMark=s.selectedMark;s.inspectorTool=s.tool;
    s.showStyle=s.showTiming=false;
  }
  auto ids=current_marks(s);
  while(s.markRows.size()<ids.size()){
    auto j=s.markRows.size();auto a=control(s,L"BUTTON",L"",WS_TABSTOP|BS_OWNERDRAW,firstMark+j,s.inspector);
    auto b=control(s,L"BUTTON",L10(L"删除",L"Delete"),WS_TABSTOP|BS_OWNERDRAW,firstDelete+j,s.inspector);s.markRows.emplace_back(a,b);
  }
  for(size_t j=0;j<ids.size();++j){auto name=std::to_wstring(j+1)+L"   "+effect_title(s.edit.marks[ids[j]].kind);
    wchar_t old[96]{};GetWindowTextW(s.markRows[j].first,old,96);if(name!=old)SetWindowTextW(s.markRows[j].first,name.c_str());InvalidateRect(s.markRows[j].first,nullptr,FALSE);}
  const auto current=text_from_utf8(chinese?la_preset_name(s.edit.preset):la_preset_name_en(s.edit.preset));
  const auto localizedPreset=app_locale::text(current.c_str());
  SetWindowTextW(s.presetBox,localizedPreset);
  for(auto hwnd:s.presetCards){EnableWindow(hwnd,TRUE);if(s.showPresets)InvalidateRect(hwnd,nullptr,FALSE);}
  for(auto hwnd:s.extraTools){EnableWindow(hwnd,!s.edit.pages.empty());InvalidateRect(hwnd,nullptr,FALSE);}
  if(const auto* style=styled_mark(s)){
    if(style->kind==LA_TEXT){
      const auto desired=mark_selected(s)?style_meta(s)->text:s.nextText;
      std::wstring old(size_t(GetWindowTextLengthW(s.textInput))+1,L'\0');GetWindowTextW(s.textInput,old.data(),int(old.size()));old.resize(wcslen(old.c_str()));if(old!=desired){s.syncingText=true;SetWindowTextW(s.textInput,desired.c_str());s.syncingText=false;}
    }
    if(auto* meta=style_meta(s)){
      SendMessageW(s.fontScale,TBM_SETPOS,TRUE,LONG(std::lround(meta->fontScale*100)));
      SendMessageW(s.strokeWeight,TBM_SETPOS,TRUE,LONG(std::lround(meta->strokeWidth)));
      SendMessageW(s.feather,TBM_SETPOS,TRUE,LONG(std::lround(meta->feather)));
    }
    wchar_t color[32];swprintf(color,32,L"#%06X",unsigned(shade_style(s)->color>>8));SetWindowTextW(s.colorButton,color);
    const auto opacityText=(style->kind!=1&&style->kind!=2&&style->kind!=3)?L10(L"不透明度",L"Opacity"):L10(L"不透明度与粗细",L"Opacity & weight");
    auto disclosure=std::wstring(opacityText);
    SetWindowTextW(s.styleButton,disclosure.c_str());
    SendMessageW(s.opacity,TBM_SETPOS,TRUE,LONG(std::lround(shade_style(s)->opacity*100)));
    SendMessageW(s.weight,TBM_SETPOS,TRUE,LONG(std::lround(style->thickness)));
  }
  const bool cap=s.selectedSegment==-1||s.selectedSegment==-2;
  SendMessageW(s.lift,TBM_SETRANGE,FALSE,MAKELONG(cap?1:48,cap?1800:300));SendMessageW(s.hold,TBM_SETRANGE,FALSE,MAKELONG(0,360));
  if(cap&&s.edit.source){auto sc=s.edit.scene();sc.mark_count=0;SendMessageW(s.lift,TBM_SETPOS,TRUE,s.selectedSegment==-1?la_intro(&sc):la_duration(&sc)-la_intro(&sc));}
  else if(auto* val=styled_mark(s)){SendMessageW(s.lift,TBM_SETPOS,TRUE,val->lift);SendMessageW(s.hold,TBM_SETPOS,TRUE,val->hold);}
  RECT rect{};GetClientRect(s.window,&rect);
  layout_inspector(s,rect.right,rect.bottom);
  if(follow&&s.selectedMark>=0){auto at=std::find(ids.begin(),ids.end(),s.selectedMark);
    if(at!=ids.end()){HWND row=s.markRows[size_t(at-ids.begin())].first;RECT r{},vp{};GetWindowRect(row,&r);MapWindowPoints(nullptr,s.inspector,(POINT*)&r,2);GetClientRect(s.inspector,&vp);
      int delta=r.top<0?r.top:r.bottom>vp.bottom?r.bottom-vp.bottom:0;if(delta){s.inspectorScroll+=delta;layout_inspector_body(s);}}}
  captions(s);
  RECT output{rect.right-s.right,s.outputY-34,rect.right,rect.bottom};InvalidateRect(s.window,&output,FALSE);
}
const wchar_t* track_hint(){return L10(L"拖边缘调时长 · 拖片段换顺序 · 自动贴合",L"Drag edges to retime · Drag clips to reorder · Clips snap together");}
void initialize_track_tip(State& s){
 s.trackTip=CreateWindowExW(WS_EX_TOPMOST,TOOLTIPS_CLASSW,nullptr,WS_POPUP|TTS_ALWAYSTIP|TTS_NOPREFIX,CW_USEDEFAULT,CW_USEDEFAULT,CW_USEDEFAULT,CW_USEDEFAULT,s.window,nullptr,GetModuleHandleW(nullptr),nullptr);
 if(!s.trackTip)return;SetWindowPos(s.trackTip,HWND_TOPMOST,0,0,0,0,SWP_NOMOVE|SWP_NOSIZE|SWP_NOACTIVATE);
 TOOLINFOW tip{sizeof(tip)};tip.hwnd=s.window;tip.uFlags=TTF_IDISHWND|TTF_SUBCLASS;tip.uId=UINT_PTR(s.seek);tip.lpszText=const_cast<wchar_t*>(track_hint());SendMessageW(s.trackTip,TTM_ADDTOOLW,0,LPARAM(&tip));
 tip.uFlags=TTF_SUBCLASS;tip.uId=71;SendMessageW(s.trackTip,TTM_ADDTOOLW,0,LPARAM(&tip));SendMessageW(s.trackTip,TTM_SETMAXTIPWIDTH,0,460);SendMessageW(s.trackTip,TTM_SETDELAYTIME,TTDT_INITIAL,550);
}
void layout(State& s){
  RECT rect;GetClientRect(s.window,&rect);const int width=rect.right,height=rect.bottom;
  s.left=std::clamp(s.left,210,std::max(210,width-s.right-360));
  s.right=std::clamp(s.right,225,std::max(225,width-s.left-360));
  const int middle=s.left+13,mid=width-s.left-s.right-26;
  auto at=move_control;
  at(s.updateButton,width-497,18,154,32);at(s.languageBox,width-335,19,160,200);at(s.githubButton,width-163,18,145,32);
  at(s.import,22,118,s.left-44,39);
  int x=22,y=164;const int right=s.left-22;HDC dc=GetDC(s.window);auto old=SelectObject(dc,s.font);
  for(auto h:{s.allAssets,s.invertAssetsButton,s.removeAssetsButton}){wchar_t text[128];GetWindowTextW(h,text,128);SIZE n{};GetTextExtentPoint32W(dc,text,int(wcslen(text)),&n);int span=std::min(right-22,std::max(55,int(n.cx)+16));if(x>22&&x+span>right){x=22;y+=32;}at(h,x,y,span,27);x+=span+6;}
  SelectObject(dc,old);ReleaseDC(s.window,dc);s.libraryZoomY=y+35;
  at(s.zoomSlider,122,s.libraryZoomY,s.left-152,24);at(s.pages,17,s.libraryZoomY+32,s.left-30,height-s.libraryZoomY-49);
  align_canvas_tools(s,middle,mid);

  const auto buttonWidth=[&](HWND h){wchar_t title[128]{};GetWindowTextW(h,title,128);HDC dc=GetDC(h);auto old=SelectObject(dc,s.font);SIZE size{};GetTextExtentPoint32W(dc,title,int(wcslen(title)),&size);SelectObject(dc,old);ReleaseDC(h,dc);return std::max(63,int(size.cx)+20);};
  const int firstW=buttonWidth(s.firstFrameControl),playW=buttonWidth(s.transport);
  at(s.firstFrameControl,middle+8,height-132,firstW,28);at(s.transport,middle+firstW+13,height-132,playW,28);at(s.seek,middle+8,height-101,mid-16,84);scroll_info(s);
  if(s.trackTip){TOOLINFOW tip{sizeof(tip)};tip.hwnd=s.window;tip.uId=71;tip.rect={middle+142,height-132,middle+mid-8,height-102};SendMessageW(s.trackTip,TTM_NEWTOOLRECTW,0,LPARAM(&tip));}
  layout_inspector(s,width,height);
  InvalidateRect(s.window,nullptr,FALSE);
}
void apply_language(State& s,int value){
  store_language(value);const auto previous=s.font;s.font=make_font(s.window);
  EnumChildWindows(s.window,[](HWND h,LPARAM font)->BOOL{SendMessageW(h,WM_SETFONT,WPARAM(font),TRUE);return TRUE;},LPARAM(s.font));DeleteObject(previous);
  const auto set=[](HWND h,const wchar_t* en){SetWindowTextW(h,app_locale::text(en));};
  set(s.window,L"Literature Motion Workspace");set(s.languageBox,L"Language");set(s.githubButton,L"Open source");set(s.frameLabel,L"Aspect ratio");
  set(s.allAssets,L"All");set(s.invertAssetsButton,L"Invert");set(s.removeAssetsButton,L"Remove");update_caption(s);
  set(s.import,L"Import PDF/jpeg/png/svg/");set(s.zoomSlider,L"Thumbnail zoom");set(s.pages,L"Pages: click the footer to toggle order");set(s.view,L"Preview");
  set(s.inspector,L"Literature parameters");set(s.markHigh,L"Highlight");set(s.markLine,L"Underline");set(s.canvasReturn,L"Preview");set(s.transport,s.playing?L"Pause":L"Play");
  set(s.colorButton,L"Mark color");set(s.opacity,L"Mark opacity");set(s.weight,L"Underline weight");set(s.fontScale,L"Font scale");set(s.strokeWeight,L"Text stroke width");set(s.strokeColor,L"Outline");set(s.feather,L"Feather");
  set(s.deleteMark,L"Delete");set(s.firstFrameControl,L"First");set(s.lift,L"Motion duration");set(s.hold,L"Hold");set(s.qualityBox,L"Quality");set(s.bgBox,L"Background");set(s.seek,L"Timeline playhead");
  set(s.exportButton,L"Export video");set(s.cancel,L"Cancel export");set(s.reveal,L"Show in File Explorer");set(s.saveVideo,L"Save as");
  for(int i=0;i<5;++i)SetWindowTextW(s.extraTools[i],mark_name(i+2));
  for(int i=0;i<13;++i)SetWindowTextW(s.presetCards[i],app_locale::text(text_from_utf8(chinese?la_preset_name(i):la_preset_name_en(i)).c_str()));
  for(auto row:s.markRows)set(row.second,L"Delete");
  SendMessageW(s.bgBox,CB_RESETCONTENT,0,0);for(auto en:{L"Dark",L"Light",L"Transparency (MOV · ProRes 4444)"})combo(s.bgBox,app_locale::text(en));SendMessageW(s.bgBox,CB_SETCURSEL,s.edit.background,0);
  SendMessageW(s.languageBox,CB_SETCURSEL,app_locale::language,0);
  if(s.trackTip){TOOLINFOW tip{sizeof(tip)};tip.hwnd=s.window;tip.uFlags=TTF_IDISHWND;tip.uId=UINT_PTR(s.seek);tip.lpszText=const_cast<wchar_t*>(track_hint());SendMessageW(s.trackTip,TTM_UPDATETIPTEXTW,0,LPARAM(&tip));tip.uFlags=0;tip.uId=71;SendMessageW(s.trackTip,TTM_UPDATETIPTEXTW,0,LPARAM(&tip));}
  s.timelineDirty=s.previewDirty=true;s.timelineFace.reset();layout(s);synchronize(s);
}

void append_sources(State& s,std::vector<fs::path> files){
  if(files.empty())return;OneEdit operation(s);
  const size_t first=s.edit.source?s.edit.source->ratios.size():0;
  auto next=s.edit.source?std::make_shared<Source>(*s.edit.source):std::make_shared<Source>(files);
  if(first)next->append(std::move(files));
  stop_play(s);close_mark_view(s);s.markingBitmap.reset();s.markingPage=-1;s.markingRasterWidth=0;
  s.edit.source=std::move(next);s.selectedSegment=-3;if(!first){s.offset=s.page=0;s.selectedMark=-1;s.inspectorScroll=0;}
  for(size_t i=first;i<s.edit.source->ratios.size();++i)s.edit.pages.push_back(int(i));
  s.previews.reset();s.thumbs.reset();
  if(!first){auto project=s.edit.scene();s.frame=la_intro(&project);}
  set_status(s,std::to_wstring(s.edit.source->ratios.size())+L" pages loaded");
  synchronize(s);
}
void open_source(State& s,bool sequence){
  Com<IFileOpenDialog> dialog;
  if(FAILED(CoCreateInstance(CLSID_FileOpenDialog,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&dialog.ptr))))
    throw AppError{L"The Windows file dialog could not start."};
  const COMDLG_FILTERSPEC doc[]={{L"PDF / JPEG / PNG / SVG",L"*.pdf;*.png;*.jpg;*.jpeg;*.svg"}};
  dialog->SetFileTypes(1,doc);
  dialog->SetOptions(FOS_FORCEFILESYSTEM|FOS_FILEMUSTEXIST|FOS_PATHMUSTEXIST|FOS_NOCHANGEDIR|FOS_ALLOWMULTISELECT);
  if(dialog->Show(s.window)!=S_OK)return;
  Com<IShellItemArray> items;if(FAILED(dialog->GetResults(&items.ptr)))return;
  DWORD count{};if(FAILED(items->GetCount(&count)))return;
  std::vector<fs::path> files;
  for(DWORD i=0;i<count;++i){Com<IShellItem> item;PWSTR p{};if(SUCCEEDED(items->GetItemAt(i,&item.ptr))&&SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH,&p))){files.emplace_back(p);CoTaskMemFree(p);}}
  append_sources(s,std::move(files));
}
fs::path save_path(State& s,const fs::path* existing=nullptr){
  Com<IFileSaveDialog> dialog;
  if(FAILED(CoCreateInstance(CLSID_FileSaveDialog,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&dialog.ptr))))
    throw AppError{L"The Windows save dialog could not start."};
  const bool alpha=existing?existing->extension()==L".mov":s.edit.background==2;
  const COMDLG_FILTERSPEC formats[]={{alpha?app_locale::text(L"ProRes 4444 with alpha"):L"H.264 MP4",alpha?L"*.mov":L"*.mp4"}};
  dialog->SetFileTypes(1,formats);dialog->SetDefaultExtension(alpha?L"mov":L"mp4");
  dialog->SetTitle(existing?L10(L"另存视频",L"Save video as"):L10(L"选择导出位置",L"Choose an export destination"));
  dialog->SetOptions(FOS_FORCEFILESYSTEM|FOS_PATHMUSTEXIST|FOS_NOCHANGEDIR|FOS_STRICTFILETYPES);
  dialog->SetFileName(existing?existing->stem().c_str():L"Literature Motion");
  if(dialog->Show(s.window)!=S_OK)return {};
  Com<IShellItem> item;
  if(FAILED(dialog->GetResult(&item.ptr)))return {};
  PWSTR value{};
  if(FAILED(item->GetDisplayName(SIGDN_FILESYSPATH,&value)))return {};
  fs::path file(value);CoTaskMemFree(value);
  auto ext=file.extension().wstring();for(auto& c:ext)c=std::towlower(c);
  if(ext!=(alpha?L".mov":L".mp4"))throw AppError{L"Choose a file with the requested video extension."};
  if(fs::exists(file))throw AppError{L"Choose a new name. Existing files are never overwritten."};
  return file;
}
void begin_export(State& s){
  if(s.exporting||!s.edit.source||s.edit.pages.empty())return;
  const auto path=save_path(s); if(path.empty())return;
  stop_play(s);close_mark_view(s);
  if(s.worker.joinable())s.worker.join();
  const auto snapshot=s.edit;
  s.cancelled=false;s.exporting=true;s.exportFinished=false;s.resultPath.clear();s.progress=0;synchronize(s);
  try{s.worker=std::thread([&s,snapshot,path]{
    bool saved=false;std::wstring result;
    try{const auto route=export_movie(snapshot,path,s.cancelled,[&s](int n){PostMessageW(s.window,progressed,n,0);});saved=true;result=route;}
    catch(const AppError& e){result=e.text;}
    catch(...){result=app_locale::text(L"Native export received an unexpected error.");}
    {std::lock_guard lock(s.resultLock);s.result=std::move(result);if(saved)s.resultPath=path;}
    PostMessageW(s.window,exported,0,0);
  });}catch(...){s.exporting=false;synchronize(s);throw;}
}
struct Grid {int padding{8},gap{8},columns{},width{},height{};};
Grid grid_for(HWND hwnd,int target){
  RECT size;GetClientRect(hwnd,&size);Grid grid;
  const int width=std::max(1,int(size.right)-2*grid.padding);
  grid.columns=target>=300?1:std::max(1,(width+grid.gap)/(target+grid.gap));grid.width=(width-(grid.columns-1)*grid.gap)/grid.columns;
  grid.height=grid.width*4/3+28;return grid;
}
Color backdrop(255,35,37,40);
void draw_label(HDC dc,HFONT font,const std::wstring& label,RECT rect,COLORREF color=RGB(236,236,235)){
  SelectObject(dc,font);SetBkMode(dc,TRANSPARENT);SetTextColor(dc,color);
  DrawTextW(dc,label.c_str(),int(label.size()),&rect,DT_SINGLELINE|DT_END_ELLIPSIS|DT_VCENTER);
}
void fill_round(Graphics& g,float x,float y,float w,float h,float radius,Color fill,Color border){
  if(w<=0||h<=0)return;
  GraphicsPath path;const float d=radius*2;
  path.AddArc(x,y,d,d,180,90);path.AddArc(x+w-d,y,d,d,270,90);
  path.AddArc(x+w-d,y+h-d,d,d,0,90);path.AddArc(x,y+h-d,d,d,90,90);path.CloseFigure();
  SolidBrush ink(fill);g.FillPath(&ink,&path);
  Pen edge(border);g.DrawPath(&edge,&path);
}
// Keep intermediate clears and text redraws out of the live HWND.
template<class Paint> void buffered(HWND hwnd,HDC dc,const RECT& dirty,Paint draw){
  RECT r{};GetClientRect(hwnd,&r);if(r.right<1||r.bottom<1)return;
  HDC mem=CreateCompatibleDC(dc);HBITMAP bm=mem?CreateCompatibleBitmap(dc,r.right,r.bottom):nullptr;
  if(!bm){if(mem)DeleteDC(mem);draw(dc);return;}auto old=SelectObject(mem,bm);
  IntersectClipRect(mem,dirty.left,dirty.top,dirty.right,dirty.bottom);draw(mem);
  BitBlt(dc,dirty.left,dirty.top,dirty.right-dirty.left,dirty.bottom-dirty.top,mem,dirty.left,dirty.top,SRCCOPY);
  SelectObject(mem,old);DeleteObject(bm);DeleteDC(mem);
}
void paint_inspector_body(State& s,HDC dc){
  RECT rect{};GetClientRect(s.inspector,&rect);const int right=rect.right-12,scroll=s.inspectorScroll;
  const auto background=GetSysColorBrush(COLOR_WINDOW);
  const auto brush=CreateSolidBrush(RGB(35,37,40));FillRect(dc,&rect,brush?brush:background);if(brush)DeleteObject(brush);
  const auto muted=RGB(172,181,176);
  const auto label=[&](int y,const std::wstring& title,bool group=false,const std::wstring& context=L""){
    if(!y)return;
    y-=scroll;
    if(group){
      RECT line{10,y-8,right,y-7};const auto edge=CreateSolidBrush(RGB(62,66,65));FillRect(dc,&line,edge);DeleteObject(edge);
    }
    RECT text{10,y,right,y+21},caption=text;
    if(!context.empty()){
      SelectObject(dc,s.font);SetTextColor(dc,muted);
      SIZE value{};GetTextExtentPoint32W(dc,context.c_str(),int(context.size()),&value);
      text.left=std::max(10L,LONG(right)-value.cx);
      caption.right=std::max(10L,text.left-6);
      DrawTextW(dc,context.c_str(),int(context.size()),&text,DT_RIGHT|DT_SINGLELINE|DT_VCENTER|DT_NOPREFIX);
    }
    draw_label(dc,s.font,title,caption,group?RGB(239,241,239):muted);
  };
  const auto note=[&](int y,const wchar_t* content){
    RECT text{10,y-scroll,right,y-scroll+42};SelectObject(dc,s.font);SetBkMode(dc,TRANSPARENT);SetTextColor(dc,muted);
    DrawTextW(dc,content,-1,&text,DT_WORDBREAK|DT_NOPREFIX);
  };
  if(!s.edit.source){note(12,L10(L"导入素材后可设置运镜和标注。",L"Import materials to set camera motion and marks."));return;}
  label(s.presetLabelY,L10(L"运镜预设",L"Camera preset"));label(s.marksLabelY,L10(L"本页标注",L"Page marks"),true,page_name(s.page));
  if(s.noMarksY)note(s.noMarksY,L10(L"本页暂无标注",L"No marks on this page."));

}
LRESULT CALLBACK inspector_body(HWND hwnd,UINT msg,WPARAM w,LPARAM l,UINT_PTR,DWORD_PTR context){
  auto& s=*reinterpret_cast<State*>(context);
  switch(msg){
  case WM_ERASEBKGND:return 1;
  case WM_PAINT:{PAINTSTRUCT paint{};const auto dc=BeginPaint(hwnd,&paint);buffered(hwnd,dc,paint.rcPaint,[&](HDC target){paint_inspector_body(s,target);});EndPaint(hwnd,&paint);return 0;}
  case WM_MOUSEWHEEL:s.inspectorScroll-=GET_WHEEL_DELTA_WPARAM(w)*56/WHEEL_DELTA;layout_inspector_body(s);return 0;
  case WM_VSCROLL:{
    SCROLLINFO info{sizeof(info),SIF_TRACKPOS};GetScrollInfo(hwnd,SB_VERT,&info);
    switch(LOWORD(w)){
    case SB_THUMBPOSITION:case SB_THUMBTRACK:s.inspectorScroll=info.nTrackPos;break;
    case SB_LINEUP:s.inspectorScroll-=29;break;
    case SB_LINEDOWN:s.inspectorScroll+=29;break;
    case SB_PAGEUP:s.inspectorScroll-=s.inspectorHeight;break;
    case SB_PAGEDOWN:s.inspectorScroll+=s.inspectorHeight;break;
    case SB_TOP:s.inspectorScroll=0;break;
    case SB_BOTTOM:s.inspectorScroll=s.inspectorContent;break;
    }
    layout_inspector_body(s);return 0;
  }
  case WM_COMMAND:case WM_HSCROLL:case WM_DRAWITEM:case WM_CTLCOLORSTATIC:case WM_CTLCOLOREDIT:case WM_NOTIFY:
    return SendMessageW(s.window,msg,w,l);
  }
  return DefSubclassProc(hwnd,msg,w,l);
}
void paint_shell(State& s,HDC dc){
  RECT size{};GetClientRect(s.window,&size);
  const int w=size.right,h=size.bottom,m=s.left+12,r=w-s.right+8;
  Graphics g(dc);g.SetSmoothingMode(SmoothingModeAntiAlias);
  g.Clear(Color(255,24,26,29));
  const Color surface(255,35,37,40),edge(255,62,66,65),mint(255,184,237,194);
  fill_round(g,13,72,s.left-19,h-84,11,surface,edge);
  fill_round(g,m,72,w-s.left-s.right-24,h-84,11,surface,edge);
  fill_round(g,r,72,s.right-20,h-84,11,surface,edge);
  fill_round(g,20,19,33,33,8,mint,mint);
  SolidBrush sheet(Color(255,42,78,57)); g.FillRectangle(&sheet,29,26,13,18);
  SolidBrush paper(Color(255,242,248,241));g.FillRectangle(&paper,31,29,9,13);
  POINT tri[3]={{33,31},{33,40},{39,36}};
  Point points[3]={{tri[0].x,tri[0].y},{tri[1].x,tri[1].y},{tri[2].x,tri[2].y}};g.FillPolygon(&sheet,points,3);
  Pen rule(edge);g.DrawLine(&rule,0,62,w,62);
  g.DrawLine(&rule,21,106,s.left-16,106);
  g.DrawLine(&rule,r+8,106,w-17,106);
  SolidBrush handle(Color(255,86,91,89));g.FillRectangle(&handle,s.left+3,h/2,3,30);g.FillRectangle(&handle,r-6,h/2,3,30);
  const auto heading=CreateFontW(-21,0,0,0,FW_SEMIBOLD,FALSE,FALSE,FALSE,DEFAULT_CHARSET,0,0,CLEARTYPE_QUALITY,0,app_locale::font());
  const HGDIOBJ previous=GetCurrentObject(dc,OBJ_FONT);
  draw_label(dc,heading,L10(L"文献动效工作台",L"Literature Motion Workspace"),{66,8,std::max(220,w-515),41});
  draw_label(dc,s.font,L"v" PDF_ANIMATOR_VERSION_WIDE,{67,39,std::max(220,w-515),59},RGB(168,177,171));
  const auto meta=RGB(168,177,171);
  draw_label(dc,s.font,L10(L"页序",L"Page order"),{25,78,s.left-9,103},meta);

  draw_label(dc,s.font,L10(L"参数",L"Parameters"),{r+16,78,w-16,103},meta);
  draw_label(dc,s.font,L10(L"缩略图",L"Zoom"),{22,s.libraryZoomY-4,117,s.libraryZoomY+28},meta);
  RECT transportRect{};GetWindowRect(s.transport,&transportRect);MapWindowPoints(nullptr,s.window,(POINT*)&transportRect,2);draw_label(dc,s.font,std::wstring(L10(L"镜头时间轴  ·  ",L"Timeline  ·  "))+track_hint(),{transportRect.right+10,h-132,r-10,h-104},meta);
  if(s.outputY){
    const int left=r+15,right=w-19,y=s.outputY;
    g.DrawLine(&rule,r+2,y,r+s.right-23,y);
    draw_label(dc,s.font,L10(L"输出",L"Output"),{left,y+3,right,y+27});
    draw_label(dc,s.font,L10(L"视频质量",L"Video quality"),{left,y+27,right,y+48},meta);
    draw_label(dc,s.font,L10(L"导出背景",L"Export background"),{left,y+78,right,y+99},meta);
    int32_t ow,oh;la_frame_size(s.edit.aspect,s.edit.uhd,&ow,&oh);
    const auto format=s.edit.background==2?L10(L"MOV · ProRes 4444 · 透明",L"MOV · ProRes 4444 · Alpha"):L"MP4 · H.264";
    const auto dimensions=std::to_wstring(ow)+L" × "+std::to_wstring(oh)+L" · 60 fps";
    draw_label(dc,s.font,format,{left,y+130,right,y+149},meta);
    draw_label(dc,s.font,dimensions,{left,y+148,right,y+167},meta);
    if(s.exportFinished&&!s.exporting){
      const int y=s.resultY;g.DrawLine(&rule,r+2,y,r+s.right-23,y);
      draw_label(dc,s.font,s.resultPath.empty()?L10(L"导出结果",L"Export result"):L10(L"视频已保存",L"Video saved"),{left,y+6,right,y+30},s.resultPath.empty()?meta:RGB(184,237,194));
    }
  }
  SelectObject(dc,previous);DeleteObject(heading);
}
void draw_preset_icon(Graphics& g,int presetIndex,Rect tile,int movingFrame){
  constexpr int pages[]{0,1,2,3,4,5,6,7};
  constexpr float ratios[]{.7071f,.7071f,.7071f,.7071f,.7071f,.7071f,.7071f,.7071f};
  constexpr int pageCounts[]{4,4,4,4,5,6,5,8,7,6,5,5,5};
  LAProject project{pages,pageCounts[presetIndex],ratios,int32_t(std::size(ratios)),nullptr,0,presetIndex,0,0,0,0,0};
  std::array<LALayer,std::size(pages)> layers{};
  const int last=std::max(0,la_intro(&project)-1);
  const auto scene=la_scene(&project,movingFrame<0?last:std::min(movingFrame,last),layers.data(),int32_t(layers.size()),nullptr,0);
  const auto root=g.Save();g.SetClip(tile);
  SolidBrush stage(Color(255,25,29,27));g.FillRectangle(&stage,tile);
  const float scale=std::min(tile.Width/1920.f,tile.Height/1080.f);
  g.TranslateTransform(tile.X+(tile.Width-1920*scale)/2,tile.Y+(tile.Height-1080*scale)/2);g.ScaleTransform(scale,scale);
  Pen pen(Color(255,196,207,200),23);SolidBrush paper(Color(255,72,85,77));
  for(int i=0;i<scene.layers;++i){
    const auto s=g.Save();const auto r=layers[i].rect;g.TranslateTransform(r.x+r.w/2,r.y+r.h/2);
    g.RotateTransform(layers[i].angle);
    g.FillRectangle(&paper,-r.w/2,-r.h/2,r.w,r.h);g.DrawRectangle(&pen,-r.w/2,-r.h/2,r.w,r.h);
    g.Restore(s);
  }
  g.Restore(root);
}
int preset_hover_frame(const State& s,const HWND card){
  if(s.hoveredPreset!=card)return -1;
  const auto elapsed=std::chrono::duration<double>(std::chrono::steady_clock::now()-s.presetStart).count();
  return int(elapsed*60)%215;
}
void end_preset_hover(State& s){
  const auto previous=s.hoveredPreset;s.hoveredPreset=nullptr;
  KillTimer(s.window,presetTimer);
  if(previous)InvalidateRect(previous,nullptr,FALSE);
}
LRESULT CALLBACK preset_card_mouse(HWND hwnd,UINT message,WPARAM wparam,LPARAM lparam,UINT_PTR,DWORD_PTR data){
  auto& s=*reinterpret_cast<State*>(data);
  if(message==WM_MOUSEMOVE&&s.hoveredPreset!=hwnd&&IsWindowEnabled(hwnd)){
    TRACKMOUSEEVENT tracking{sizeof(tracking),TME_LEAVE,hwnd,0};TrackMouseEvent(&tracking);
    end_preset_hover(s);s.hoveredPreset=hwnd;s.presetStart=std::chrono::steady_clock::now();
    SetTimer(s.window,presetTimer,32,nullptr);InvalidateRect(hwnd,nullptr,FALSE);
  }
  if((message==WM_MOUSELEAVE||message==WM_SHOWWINDOW&&!wparam||message==WM_NCDESTROY)&&s.hoveredPreset==hwnd)
    end_preset_hover(s);
  return DefSubclassProc(hwnd,message,wparam,lparam);
}
void draw_button(State& s,const DRAWITEMSTRUCT& item){
  const auto disabled=(item.itemState&ODS_DISABLED)!=0,pressed=(item.itemState&ODS_SELECTED)!=0;
  const bool presetCard=item.CtlID>=firstPreset&&item.CtlID<firstPreset+s.presetCards.size();
  const auto indices=item.CtlID>=firstMark&&item.CtlID<firstDelete?current_marks(s):std::vector<int>{};
  const bool markRow=item.CtlID>=firstMark&&item.CtlID<firstMark+indices.size();
  const bool selected=(presetCard&&int(item.CtlID)-firstPreset==s.edit.preset)
    ||(markRow&&indices[item.CtlID-firstMark]==s.selectedMark);
  const bool primary=item.CtlID==exportId||item.CtlID==openPdf||
    (item.CtlID==highlight&&s.tool==0)||(item.CtlID==underline&&s.tool==1)||(item.CtlID>=firstExtraTool&&item.CtlID<firstExtraTool+5&&s.tool==int(item.CtlID)-firstExtraTool+2);
  const Color mint(255,184,237,194),muted(255,78,102,86),swatch(255,43,47,48);
  const Color fg=primary&&!disabled?Color(255,22,44,35):disabled?Color(255,163,172,167):Color(255,238,242,239);
  Color bg=primary?(disabled?muted:pressed?Color(255,132,197,151):mint):selected?Color(255,56,76,65):pressed?Color(255,66,72,69):swatch;
  Graphics g(item.hDC);g.Clear(Color(255,35,37,40));g.SetSmoothingMode(SmoothingModeAntiAlias);
  RECT rect=item.rcItem;fill_round(g,1,1,rect.right-2,rect.bottom-2,8,bg,((item.itemState&ODS_FOCUS)||selected)?mint:Color(255,83,93,87));
  wchar_t text[128]{};GetWindowTextW(item.hwndItem,text,128);
  SelectObject(item.hDC,s.font);SetTextColor(item.hDC,RGB(fg.GetR(),fg.GetG(),fg.GetB()));SetBkMode(item.hDC,TRANSPARENT);
  if(item.CtlID==githubId){
    static auto icon=lunasvg::Document::loadFromData(github_svg);if(icon){auto pixels=icon->renderToBitmap(19,19);
      Bitmap bitmap(19,19,pixels.stride(),PixelFormat32bppPARGB,pixels.data());g.DrawImage(&bitmap,9,(rect.bottom-19)/2);}
    rect.left+=31;rect.right-=4;DrawTextW(item.hDC,text,-1,&rect,DT_SINGLELINE|DT_VCENTER|DT_END_ELLIPSIS|DT_NOPREFIX);
  }else if(presetCard){
    draw_preset_icon(g,int(item.CtlID)-firstPreset,Rect(7,6,rect.right-14,42),preset_hover_frame(s,item.hwndItem));
    rect.left+=7;rect.right-=7;rect.top=50;rect.bottom-=4;
    DrawTextW(item.hDC,text,-1,&rect,DT_CENTER|DT_SINGLELINE|DT_VCENTER|DT_END_ELLIPSIS|DT_NOPREFIX);
  }else if((item.CtlID==markColor||item.CtlID==strokeColorId)&&styled_mark(s)){
    const auto rgba=item.CtlID==strokeColorId&&style_meta(s)?style_meta(s)->strokeColor:shade_style(s)->color;
    const Color color(255,BYTE(rgba>>24),BYTE(rgba>>16),BYTE(rgba>>8));
    fill_round(g,7,(rect.bottom-15)/2,16,15,3,color,Color(255,128,137,131));
    rect.left+=22;DrawTextW(item.hDC,text,-1,&rect,DT_CENTER|DT_SINGLELINE|DT_VCENTER);
  }else if(item.CtlID==openPdf){
    rect.left+=4;rect.right-=4;rect.top+=3;rect.bottom-=3;DrawTextW(item.hDC,text,-1,&rect,DT_CENTER|DT_WORDBREAK|DT_NOPREFIX);
  }else if(markRow){
    rect.left+=10;DrawTextW(item.hDC,text,-1,&rect,DT_SINGLELINE|DT_VCENTER|DT_END_ELLIPSIS);
  }else{
    if(item.CtlID==presetToggle||item.CtlID==styleToggle||item.CtlID==timingToggle){
      const bool up=item.CtlID==presetToggle?s.showPresets:item.CtlID==styleToggle?s.showStyle:s.showTiming;
      const int x=rect.right-13,y=rect.bottom/2;
      const Point arrow[]{{x-3,y+(up?2:-2)},{x,y+(up?-1:1)},{x+3,y+(up?2:-2)}};
      const Pen pen(fg,1.35f);g.DrawLines(&pen,arrow,3);rect.right-=11;
    }
    DrawTextW(item.hDC,text,-1,&rect,DT_CENTER|DT_SINGLELINE|DT_VCENTER|DT_END_ELLIPSIS|DT_NOPREFIX);
  }
}
LRESULT paint_inspector_slider(const NMCUSTOMDRAW& item){
  if(item.dwDrawStage!=CDDS_PREPAINT)return CDRF_DODEFAULT;
  RECT client{},thumb{};GetClientRect(item.hdr.hwndFrom,&client);
  SendMessageW(item.hdr.hwndFrom,TBM_GETTHUMBRECT,0,reinterpret_cast<LPARAM>(&thumb));
  Graphics g(item.hdc);g.Clear(Color(255,35,37,40));g.SetSmoothingMode(SmoothingModeAntiAlias);
  const int x=(thumb.left+thumb.right)/2,y=client.bottom/2;
  const Color mint(255,184,237,194),rail(255,73,83,77);
  fill_round(g,7,y-2,client.right-14,4,2,rail,rail);
  if(x>7)fill_round(g,7,y-2,x-7,4,2,mint,mint);
  const Pen edge(mint,GetFocus()==item.hdr.hwndFrom?2.f:1.f);g.DrawLine(&edge,x,y-6,x,y+6);
  return CDRF_SKIPDEFAULT;
}
struct TimelineArea {
  int left{12}, y{25}, width{}, height{19};
  int at(int frame,int total) const {return left+int(std::lround(float(frame)*width/std::max(1,total-1)));}
  int frame(int x,int total) const {return int(std::lround(float(std::clamp(x-left,0,width))*std::max(0,total-1)/std::max(1,width)));}
};
float tape_scale(State& s,int visible){
 int shortest=18000;for(const auto& c:clip_spans(s))shortest=std::min(shortest,std::max(1,c.b-c.a));
 if(s.dragPpf>0)return s.dragPpf;
 return std::max({1.35f,float(std::max(96,MulDiv(104,int(GetDpiForWindow(s.seek)),96)))/shortest,float(visible)/std::max(1,s.timelineFrames-1)});
}
TimelineArea timeline_area(HWND hwnd){
 RECT r{};GetClientRect(hwnd,&r);auto* s=reinterpret_cast<State*>(GetWindowLongPtrW(GetParent(hwnd),GWLP_USERDATA));
 int pane=std::max(1,int(r.right)-25),wide=pane,scroll=0;
 if(s&&s->edit.source){wide=std::max(pane,int(std::lround(tape_scale(*s,pane)*std::max(1,s->timelineFrames-1))));scroll=std::clamp(s->timelineScroll,0,std::max(0,wide-pane));}
 return {12-scroll,20,wide,std::max(1,int(r.bottom)-22)};
}
void scroll_info(State& s){
 if(!s.seek)return;RECT r{};GetClientRect(s.seek,&r);int pane=std::max(1,int(r.right)-25);
 int wide=s.edit.source?std::max(pane,int(std::lround(tape_scale(s,pane)*std::max(1,s.timelineFrames-1)))):pane;
 s.timelineScroll=std::clamp(s.timelineScroll,0,std::max(0,wide-pane));SCROLLINFO info{sizeof(info),SIF_POS};info.nPos=s.timelineScroll;
 if(s.scrollRange!=wide||s.scrollClient!=pane){s.scrollRange=wide;s.scrollClient=pane;info.fMask|=SIF_RANGE|SIF_PAGE;info.nMin=0;info.nMax=wide-1;info.nPage=pane;}
 SetScrollInfo(s.seek,SB_HORZ,&info,TRUE);
}
void scroll_track(State& s,int left){
 auto old=s.timelineScroll;s.timelineScroll=left;scroll_info(s);if(old!=s.timelineScroll){s.timelineDirty=true;InvalidateRect(s.seek,nullptr,FALSE);}
}
void reveal_clip(State& s,int id){
 RECT r{};GetClientRect(s.seek,&r);auto t=timeline_area(s.seek);
 for(const auto& c:clip_spans(s))if(c.id==id){int a=t.at(c.a,s.timelineFrames),b=t.at(std::min(s.timelineFrames-1,c.b),s.timelineFrames);
   if(a<14)scroll_track(s,s.timelineScroll+a-18);else if(b>r.right-12)scroll_track(s,s.timelineScroll+std::min(a-18,b-int(r.right)+16));break;}
}
const std::vector<ClipSpan>& clip_spans(State& s){
  if(s.spanValid)return s.spanCache;s.spanCache.clear();s.spanValid=true;
  if(!s.edit.source||s.edit.pages.empty())return s.spanCache;const auto sc=s.edit.scene();int last=la_intro(&sc);
  auto& result=s.spanCache;result.push_back({-1,0,last});
  for(size_t i=0;i<s.edit.marks.size();++i){const auto& m=s.edit.marks[i];const int a=la_mark_start(&sc,int(i));if(a<la_intro(&sc))continue;
    const int end=a+std::clamp(m.lift?m.lift:90,48,300)+std::clamp(m.hold,0,360);result.push_back({int(i),a,end});last=end;}
  result.push_back({-2,last,la_duration(&sc)});return result;
}
int span_edge(int x,int left,int right){
  const int hot=std::min(9,std::max(1,(right-left)/3));return x-left<hot?-1:right-x<=hot?1:0;
}
int page_at_frame(State& s,int frame){
  if(s.edit.pages.empty())return -1;const auto model=s.edit.scene();std::vector<LALayer> layers(s.edit.pages.size());
  auto r=la_scene(&model,frame,layers.data(),int(layers.size()),nullptr,0);return r.layers?layers[r.layers-1].page:s.edit.pages.front();
}
void retime_at(State& s,HWND hwnd,int x){
  if(s.edgeSegment==-3)return;const float ppf=s.dragPpf>0?s.dragPpf:float(timeline_area(hwnd).width)/std::max(1,s.edgeTotal-1);
  int delta=int(std::lround((x-s.edgeX+s.timelineScroll-s.pressScroll)/ppf));
  if(delta&&GetKeyState(VK_MENU)>=0){const int from=s.edgeSide<0?s.edgeStart:s.edgeEnd;delta=magnetic_track::snap_edge(from+delta,s.dragAssists,ppf)-from;}
  if(!delta){
    if(!s.edgeChanged)return;if(s.edgeSegment==-1)s.edit.introFrames=s.edgeOriginal;else if(s.edgeSegment==-2)s.edit.outroFrames=s.edgeOriginal;
    else{auto& m=s.edit.marks[s.edgeSegment];m.start=s.edgeOriginal;m.lift=s.edgeRawLift;m.hold=s.edgeHold;}s.edgeChanged=false;
  }else if(s.edgeSegment<0){
    s.edgeChanged=true;const int original=s.edgeEnd-s.edgeStart;
    auto& duration=s.edgeSegment==-1?s.edit.introFrames:s.edit.outroFrames;
    duration=std::clamp(original+std::min(s.edgeSide>0?delta:-delta,std::max(0,18000-s.edgeTotal)),1,1800);
  }else{
    s.edgeChanged=true;auto& m=s.edit.marks[s.edgeSegment];const int end=s.edgeEnd;
    int length;
    length=std::clamp(s.edgeEnd-s.edgeStart+std::min(s.edgeSide<0?-delta:delta,std::max(0,18000-s.edgeTotal)),48,660);m.start=0;
    const int ideal=int(std::lround(float(length)*s.edgeLift/std::max(1,s.edgeLift+s.edgeHold)));
    m.lift=std::clamp(ideal,std::max(48,length-360),std::min(300,length));m.hold=length-m.lift;
  }
  // Never seek to the clip: only clamp automatically if the project got shorter than the playhead.
  check_span_structure(s);s.timelineDirty=s.previewDirty=true;s.previewSnapshot.reset();s.timelineFrames=duration(s);synchronize(s,false);
}
void ensure_bitmap(std::unique_ptr<Bitmap>& bitmap,int width,int height);
void draw_timeline(State& s,HWND control,HDC dc){
  RECT client{};GetClientRect(control,&client);
  const int width=std::max(1L,client.right),height=std::max(1L,client.bottom);
  const auto range=timeline_area(control);const int total=s.timelineFrames;
  const bool enabled=IsWindowEnabled(control);
  const auto x=[&](int value){return range.at(std::clamp(value,0,total-1),total);};
  if(s.timelineDirty||!s.timelineFace||s.timelineFace->GetWidth()!=UINT(width)||s.timelineFace->GetHeight()!=UINT(height)){
    ensure_bitmap(s.timelineFace,width,height);
    Graphics face(s.timelineFace.get());face.Clear(Color(255,35,37,40));
    SolidBrush rail(Color(255,51,57,54));face.FillRectangle(&rail,range.left,range.y,range.width,range.height);
    const auto& clips=clip_spans(s);
    for(const auto& clip:clips){
      const int a=x(clip.a),b=x(clip.b);if(b<=a)continue;
      const bool sel=s.selectedSegment==clip.id;Color base;
      if(clip.id==-1)base=Color(255,68,62,102);else if(clip.id==-2)base=Color(255,39,80,76);else{
        const Color colors[]={Color(255,112,87,42),Color(255,108,54,76),Color(255,68,80,102),Color(255,92,68,55),Color(255,72,72,106),Color(255,67,86,78),Color(255,95,68,94)};base=colors[std::clamp(s.edit.marks[clip.id].kind,0,6)];}
      SolidBrush panel(base);face.FillRectangle(&panel,a+1,range.y+1,std::max(1,b-a-2),range.height-2);
      Pen edge(sel?Color(255,184,237,194):Color(255,144,156,152),sel?2.f:1.f);face.DrawRectangle(&edge,a+1,range.y+1,std::max(1,b-a-3),range.height-3);
      if((s.hoverId==clip.id&&s.hoverSide)||s.edgeSegment==clip.id){const int side=s.edgeSegment==clip.id?s.edgeSide:s.hoverSide;
        SolidBrush active(Color(255,190,246,206));face.FillRectangle(&active,side<0?a+1:b-4,range.y+1,3,range.height-2);}

    }
    const auto output=face.GetHDC();
    for(const auto& clip:clips){int a=x(clip.a),b=x(clip.b);if(b<0||a>width)continue;
      auto page=clip.id<0?std::wstring(L10(L"页序",L"Page order")):page_name(s.edit.marks[clip.id].page);
      auto effect=clip.id==-1?std::wstring(L10(L"堆叠入场",L"Stack entrance")):clip.id==-2?std::wstring(L10(L"文献离场",L"Exit")):effect_title(s.edit.marks[clip.id].kind);
      RECT top{a+6,range.y+1,b-4,range.y+range.height/2},bottom{a+6,top.bottom,b-4,range.y+range.height-1};
      SelectObject(output,s.font);SetBkMode(output,TRANSPARENT);SetTextColor(output,RGB(243,246,242));
      DrawTextW(output,page.c_str(),int(page.size()),&top,DT_SINGLELINE|DT_VCENTER|DT_END_ELLIPSIS|DT_NOPREFIX);
      SetTextColor(output,RGB(212,222,214));DrawTextW(output,effect.c_str(),int(effect.size()),&bottom,DT_SINGLELINE|DT_VCENTER|DT_END_ELLIPSIS|DT_NOPREFIX);
    }
    const double px=double(range.width)/std::max(1,total-1);int every=1;for(int step:{1,3,6,12,30,60,120,300,600,1200,3000}){every=step;if(step*px>=73)break;}
    const int first=std::max(0,range.frame(0,total)/every*every);
    for(int tick=first;tick<total&&x(tick)<width;tick+=every){const int xx=x(tick);wchar_t value[36];swprintf(value,36,L"%.1fs",tick/60.);draw_label(output,s.font,value,{xx,0,xx+60,15},RGB(156,171,161));}
    face.ReleaseHDC(output);s.timelineDirty=false;
  }
  ensure_bitmap(s.timelineBuffer,width,height);
  Graphics g(s.timelineBuffer.get());g.SetSmoothingMode(SmoothingModeAntiAlias);
  g.DrawImage(s.timelineFace.get(),0,0);
  const int px=x(s.frame);const Color color=enabled?Color(255,184,237,194):Color(255,107,127,114);
  SolidBrush tip(color);
  const Point triangle[]={{px-6,range.y-11},{px+6,range.y-11},{px,range.y-3}};
  g.FillPolygon(&tip,triangle,3);
  Pen line(color,GetFocus()==control?2.f:1.f);g.DrawLine(&line,px,range.y-3,px,range.y+range.height);
  if(s.clipDragging&&s.insertFrame>=0){Pen snap(Color(255,166,251,187),3.f);const int xx=x(s.insertFrame);g.DrawLine(&snap,xx,range.y-5,xx,range.y+range.height);}
  Graphics target(dc);target.DrawImage(s.timelineBuffer.get(),0,0);
}
void clip_target(State& s,HWND hwnd,int x){
 const auto& clips=clip_spans(s);const auto t=timeline_area(hwnd);int f=t.frame(x,s.timelineFrames);
 s.insertSlot=magnetic_track::insertion(clips,f);s.insertFrame=-1;
 for(const auto& c:clips){if(c.id==s.insertSlot){s.insertFrame=c.a;break;}if(c.id>=0)s.insertFrame=c.b;}
 InvalidateRect(hwnd,nullptr,FALSE);
}
void commit_clip_move(State& s){
 int src=s.moveClip,dst=s.insertSlot,n=int(s.edit.marks.size());if(src<0||src>=n||dst<0||dst>n)return;
 if(dst>src)--dst;if(dst==src)return;
 auto& e=s.edit;e.extra.resize(n);auto m=e.marks[src];auto d=std::move(e.extra[src]);e.marks.erase(e.marks.begin()+src);e.extra.erase(e.extra.begin()+src);
 e.marks.insert(e.marks.begin()+dst,m);e.extra.insert(e.extra.begin()+dst,std::move(d));for(auto& mark:e.marks)mark.start=0;
 s.selectedMark=s.selectedSegment=dst;s.page=m.page;s.tool=m.kind;
}
void drag_scroll_tick(State& s,HWND hwnd,int pointer){
  RECT r{};GetClientRect(hwnd,&r);int step=pointer<25?-std::min(120,25-pointer):pointer>r.right-25?std::min(120,int(pointer-r.right+25)):0;
  if(step){scroll_track(s,s.timelineScroll+step);if(s.clipDragging)clip_target(s,hwnd,pointer);else if(s.edgeSegment!=-3)retime_at(s,hwnd,pointer);}
}
LRESULT CALLBACK timeline_mouse(HWND hwnd,UINT msg,WPARAM w,LPARAM l,UINT_PTR,DWORD_PTR data){
  auto& s=*reinterpret_cast<State*>(data);
  const auto seek=[&](int frame){
    stop_play(s);const bool changed=s.sourceView||s.tool>=0||s.selectedSegment!=-3;if(changed){close_mark_view(s);s.selectedMark=-1;s.selectedSegment=-3;}
    s.frame=std::clamp(frame,0,s.timelineFrames-1);
    synchronize(s,changed);
  };
  const auto finish=[&](){
    KillTimer(hwnd,144);s.dragPpf=0;s.moveClip=-1;s.insertSlot=s.insertFrame=-1;s.clipDragging=false;scroll_info(s);
    if(s.timelineScrubbing){s.timelineScrubbing=false;s.previewDirty=true;InvalidateRect(s.view,nullptr,FALSE);}
  };
  switch(msg){
  case WM_ERASEBKGND:return 1;
  case WM_PAINT:{PAINTSTRUCT paint{};const auto dc=BeginPaint(hwnd,&paint);draw_timeline(s,hwnd,dc);EndPaint(hwnd,&paint);return 0;}
  case WM_LBUTTONDOWN:{
    if(!IsWindowEnabled(hwnd))return 0;SetFocus(hwnd);
    const int px=GET_X_LPARAM(l),py=GET_Y_LPARAM(l);const auto area=timeline_area(hwnd);
    if(py>=area.y&&py<=area.y+area.height){
      const auto& clips=clip_spans(s);
      for(size_t i=0;i<clips.size();++i){const auto c=clips[i];
        const int a=area.at(std::min(s.timelineFrames-1,c.a),s.timelineFrames),b=area.at(std::min(s.timelineFrames-1,c.b),s.timelineFrames);
        if(px<a||(px>=b&&i+1<clips.size())||px>b)continue;
        stop_play(s);s.selectedSegment=c.id;const int side=span_edge(px,a,b);
        if(side){s.dragPpf=float(area.width)/std::max(1,s.timelineFrames-1);s.pressScroll=s.timelineScroll;s.dragAssists={s.frame};
          for(const auto& segment:clips)if(segment.id!=c.id){s.dragAssists.push_back(segment.a);s.dragAssists.push_back(segment.b);}
          const int editPage=c.id>=0?s.edit.marks[c.id].page:page_at_frame(s,c.id==-1?std::max(c.a,c.b-2):c.a);enter_source(s,editPage,c.id>=0?c.id:-1);s.tool=c.id>=0?s.edit.marks[c.id].kind:-1;begin_edit(s,Gesture::Retime);
          s.edgeSegment=c.id;s.edgeChanged=false;s.edgeOriginal=c.id==-1?s.edit.introFrames:c.id==-2?s.edit.outroFrames:s.edit.marks[c.id].start;s.edgeSide=side;s.edgeX=px;s.edgeTotal=s.timelineFrames;s.edgeStart=c.a;s.edgeEnd=c.b;s.edgePrev=i?clips[i-1].b:0;
          s.edgeRawLift=c.id>=0?s.edit.marks[c.id].lift:0;s.edgeLift=c.id>=0?std::clamp(s.edgeRawLift?s.edgeRawLift:90,48,300):0;s.edgeHold=c.id>=0?s.edit.marks[c.id].hold:clips.size()>2;
          SetCapture(hwnd);SetTimer(hwnd,144,35,nullptr);synchronize(s);return 0;}
        const int page=c.id>=0?s.edit.marks[c.id].page:page_at_frame(s,c.id==-1?std::max(c.a,c.b-2):c.a);
        enter_source(s,page,c.id>=0?c.id:-1);s.tool=c.id>=0?s.edit.marks[c.id].kind:-1;
        if(c.id>=0){s.moveClip=c.id;s.moveX=px;s.pressScroll=s.timelineScroll;s.dragPpf=float(area.width)/std::max(1,s.timelineFrames-1);s.clipDragging=false;SetCapture(hwnd);SetTimer(hwnd,144,35,nullptr);}
        synchronize(s);return 0;
      }
    }
    SetCapture(hwnd);s.timelineScrubbing=true;seek(area.frame(px,s.timelineFrames));return 0;
  }
  case WM_MOUSEMOVE:{
    const int x=GET_X_LPARAM(l);auto t=timeline_area(hwnd);if(GetCapture()==hwnd){
      if(s.edgeSegment!=-3)retime_at(s,hwnd,x);
      else if(s.moveClip>=0){if(!s.clipDragging&&std::abs(x-s.moveX)>=GetSystemMetrics(SM_CXDRAG)){s.clipDragging=true;begin_edit(s,Gesture::Sort);}if(s.clipDragging)clip_target(s,hwnd,x);}
      else seek(t.frame(x,s.timelineFrames));return 0;}
    int id=-3,side=0;if(GET_Y_LPARAM(l)>=t.y)for(const auto& c:clip_spans(s)){int a=t.at(c.a,s.timelineFrames),b=t.at(std::min(s.timelineFrames-1,c.b),s.timelineFrames);
      if(x>=a&&x<b){id=c.id;side=span_edge(x,a,b);break;}}
    if(id!=s.hoverId||side!=s.hoverSide){s.hoverId=id;s.hoverSide=side;s.timelineDirty=true;InvalidateRect(hwnd,nullptr,FALSE);}
    TRACKMOUSEEVENT tr{sizeof(tr),TME_LEAVE,hwnd,0};TrackMouseEvent(&tr);break;}
  case WM_MOUSELEAVE:s.hoverId=-3;s.hoverSide=0;s.timelineDirty=true;InvalidateRect(hwnd,nullptr,FALSE);break;
  case WM_LBUTTONUP:
    if(GetCapture()==hwnd){if(s.edgeSegment!=-3)retime_at(s,hwnd,GET_X_LPARAM(l));if(s.clipDragging){clip_target(s,hwnd,GET_X_LPARAM(l));commit_clip_move(s);}
      end_edit(s,Gesture::Sort);end_edit(s,Gesture::Retime);s.edgeSegment=-3;ReleaseCapture();synchronize(s);}finish();return 0;
  case WM_CAPTURECHANGED:case WM_CANCELMODE:
    if(s.edgeSegment!=-3&&s.gesture==Gesture::Retime&&s.before){s.edit=s.before->edit;s.before.reset();s.gesture=Gesture::None;s.edgeSegment=-3;synchronize(s);}
    end_edit(s,Gesture::Sort);end_edit(s,Gesture::Retime);s.edgeSegment=-3;finish();break;
  case WM_TIMER:if(w==144&&GetCapture()==hwnd&&(s.clipDragging||s.edgeSegment!=-3)){
    POINT pt;GetCursorPos(&pt);ScreenToClient(hwnd,&pt);drag_scroll_tick(s,hwnd,pt.x);return 0;}break;
  case WM_MOUSEWHEEL:case WM_MOUSEHWHEEL:scroll_track(s,s.timelineScroll+(msg==WM_MOUSEWHEEL?-1:1)*GET_WHEEL_DELTA_WPARAM(w)*78/WHEEL_DELTA);return 0;
  case WM_HSCROLL:{if(l)break;SCROLLINFO si{sizeof(si),SIF_TRACKPOS};GetScrollInfo(hwnd,SB_HORZ,&si);int x=s.timelineScroll;
    switch(LOWORD(w)){case SB_LINELEFT:x-=44;break;case SB_LINERIGHT:x+=44;break;case SB_PAGELEFT:x-=s.scrollClient;break;case SB_PAGERIGHT:x+=s.scrollClient;break;case SB_THUMBTRACK:case SB_THUMBPOSITION:x=si.nTrackPos;break;}scroll_track(s,x);return 0;}
  case WM_GETDLGCODE:return DLGC_WANTARROWS|DLGC_WANTCHARS;
  case WM_KEYDOWN:
    if(w==VK_ESCAPE&&GetCapture()==hwnd&&(s.edgeSegment!=-3||s.moveClip>=0)){ReleaseCapture();return 0;}
    if(shortcut(s,hwnd,w,GetKeyState(VK_CONTROL)<0,GetKeyState(VK_SHIFT)<0,GetKeyState(VK_MENU)<0))return 0;
    if(w==VK_LEFT||w==VK_RIGHT){seek(s.frame+(w==VK_LEFT?-1:1)*(GetKeyState(VK_SHIFT)<0?10:1));return 0;}
    if(w==VK_HOME||w==VK_END){seek(w==VK_HOME?0:s.timelineFrames-1);return 0;}
    if(w==VK_SPACE){start_pause(s);return 0;}
    break;
  case WM_SETCURSOR:
    if(LOWORD(l)==HTCLIENT&&IsWindowEnabled(hwnd)){POINT pt{};GetCursorPos(&pt);ScreenToClient(hwnd,&pt);auto a=timeline_area(hwnd);bool edge=s.edgeSegment!=-3;
      if(!edge&&pt.y>=a.y)for(auto c:clip_spans(s)){int x1=a.at(c.a,s.timelineFrames),x2=a.at(std::min(s.timelineFrames-1,c.b),s.timelineFrames);if(pt.x>=x1&&pt.x<=x2&&span_edge(pt.x,x1,x2)){edge=true;break;}}
      SetCursor(LoadCursorW(nullptr,edge?IDC_SIZEWE:IDC_HAND));return TRUE;}break;
  case WM_ENABLE:case WM_SETFOCUS:case WM_KILLFOCUS:InvalidateRect(hwnd,nullptr,FALSE);break;
  }
  return DefSubclassProc(hwnd,msg,w,l);
}
void paint_grid(HWND hwnd,State& s,HDC dc){
  RECT client;GetClientRect(hwnd,&client);Graphics g(dc);g.Clear(backdrop);
  if(!s.edit.source){draw_label(dc,s.font,L10(L"从 PDF 或图片序列开始",L"Start with a PDF or image sequence"),{10,5,client.right-5,40});return;}
  const auto layout=grid_for(hwnd,s.thumbWidth);const auto assets=library_pages(s.edit);const auto count=int(assets.size());
  if(!count){draw_label(dc,s.font,app_locale::text(L"Import more assets to continue."),{10,6,client.right-10,52});return;}
  const int max=std::max(0,((count+layout.columns-1)/layout.columns)*(layout.height+layout.gap)-int(client.bottom));
  s.offset=std::clamp(s.offset,0,max);
  const int first=std::min(count,std::max(0,s.offset/(layout.height+layout.gap)*layout.columns));
  for(int i=first;i<count;++i){
    const int x=layout.padding+i%layout.columns*(layout.width+layout.gap),y=layout.padding+i/layout.columns*(layout.height+layout.gap)-s.offset;
    if(y>=client.bottom)break;
    const int page=assets[i];
    const auto selected=std::find(s.edit.pages.begin(),s.edit.pages.end(),page);
    SolidBrush card(page==s.page?Color(255,60,81,68):Color(255,46,46,49));
    g.FillRectangle(&card,x,y,layout.width,layout.height);
    try{
      Bitmap& image=s.thumbs.get(*s.edit.source,page,std::min(576,layout.width*2));
      const float w=std::min(float(layout.width-8),float(layout.height-34)*image.GetWidth()/image.GetHeight());
      const float h=w*image.GetHeight()/image.GetWidth();
      g.DrawImage(&image,RectF(x+(layout.width-w)/2,y+4,w,h));
    }catch(const AppError& e){draw_label(dc,s.font,e.text,{x+4,y+2,x+layout.width-4,y+28});}
    const int closeSize=24,cx=x+layout.width-closeSize-5,cy=y+5;
    fill_round(g,cx,cy,closeSize,closeSize,6,Color(235,29,40,33),Color(255,135,157,141));
    const Pen cross(Color(255,239,247,240),1.7f);g.DrawLine(&cross,cx+7,cy+7,cx+17,cy+17);g.DrawLine(&cross,cx+17,cy+7,cx+7,cy+17);
    const auto title=page_name(page);
    const auto chosen=selected!=s.edit.pages.end();
    const auto order=chosen?std::to_wstring(selected-s.edit.pages.begin()+1):std::wstring();
    const int diameter=std::max(20,8+int(order.size())*8),by=y+layout.height-25,bx=x+layout.width-diameter-7;
    const Color mint(255,184,237,194);
    if(chosen){const SolidBrush fill(mint);g.FillEllipse(&fill,bx,by,diameter,20);}
    else{const Pen ring(Color(255,147,164,154),1.f);g.DrawEllipse(&ring,bx,by,diameter-1,19);}
    if(chosen){
      RECT badge{bx,by,bx+diameter,by+20};
      SelectObject(dc,s.font);SetBkMode(dc,TRANSPARENT);SetTextColor(dc,RGB(28,53,39));
      DrawTextW(dc,order.c_str(),int(order.size()),&badge,DT_CENTER|DT_VCENTER|DT_SINGLELINE|DT_NOPREFIX);
    }
    draw_label(dc,s.font,title,{x+7,y+layout.height-27,bx-4,y+layout.height-1});
  }
}
bool preview_transition(const State& s){return s.resizingWindow||s.splitLeft||s.splitRight;}
void ensure_bitmap(std::unique_ptr<Bitmap>& bitmap,int width,int height){
  if(!bitmap||int(bitmap->GetWidth())!=width||int(bitmap->GetHeight())!=height)
    bitmap=std::make_unique<Bitmap>(width,height,PixelFormat32bppARGB);
}
LAPaint page_mark(const LAMark& mark,LARect rect,int index=0){
  return {mark.page,mark_viewport::visible_mark(rect,mark.kind==1,mark.thickness),mark.color,mark.opacity,mark.kind,index,1.f,1.f};
}
void request_preview(State& s,int width,int height,bool interactive,bool lens=false){
  if(!s.previewSnapshot)s.previewSnapshot=std::make_shared<Edit>(s.edit);
  const native_preview::SoftwarePreview::Sample sample{s.previewSnapshot,lens?s.styleLensFrame:s.frame,width,height,
    interactive?Sampling::Interactive:Sampling::Full,lens?s.styleLensToken:0};
  if(s.lastPreviewRequest==sample)return;
  s.lastPreviewRequest=sample;
  s.softwarePreview.request(s.window,previewComposed,sample);
}
LARect make_lens_crop(LARect mark){
  const float scale=std::clamp(std::min(.7f/std::max(mark.w,.001f),.48f/std::max(mark.h,.001f)),1.15f,4.f);
  const float part=1/scale;
  return {std::clamp(mark.x+mark.w/2-part/2,0.f,1-part),
          std::clamp(mark.y+mark.h/2-part/2,0.f,1-part),part,part};
}
void checker_background(Graphics& g,State& s,const Rect& film){
  if(!s.checkerTile){
    s.checkerTile=std::make_unique<Bitmap>(20,20,PixelFormat32bppARGB);
    const SolidBrush lighter(Color(255,91,91,91));
    Graphics tile(s.checkerTile.get());tile.Clear(Color(255,74,74,74));
    tile.FillRectangle(&lighter,0,0,10,10);tile.FillRectangle(&lighter,10,10,10,10);
  }
  TextureBrush checker(s.checkerTile.get(),WrapModeTile);checker.TranslateTransform(float(film.X),float(film.Y));
  g.FillRectangle(&checker,film);
}
void paint_style_focus(Graphics& g,State& s,const Rect& film){
  request_preview(s,film.Width,film.Height,false,true);
  if(s.edit.background==2)checker_background(g,s,film);
  else{
    const SolidBrush base(s.edit.background==1?Color(255,233,233,229):Color(255,26,28,32));g.FillRectangle(&base,film);
  }
  if(s.styleLensBuffer){
    const auto crop=s.styleLensCrop;
    const float w=float(s.styleLensBuffer->GetWidth()),h=float(s.styleLensBuffer->GetHeight());
    g.SetInterpolationMode(InterpolationModeHighQualityBicubic);
    g.DrawImage(s.styleLensBuffer.get(),RectF(float(film.X),float(film.Y),float(film.Width),float(film.Height)),
      crop.x*w,crop.y*h,crop.w*w,crop.h*h,UnitPixel);
  }else if(s.compositionBuffer){
    g.DrawImage(s.compositionBuffer.get(),film);
  }
}
void paint_preview(HWND hwnd,State& s,HDC dc){
  RECT client;GetClientRect(hwnd,&client);const int width=client.right,height=client.bottom;
  if(width<20||height<20)return;
  if(s.allowGpuPreview&&s.edit.source&&!s.sourceView&&!s.exporting&&!s.styleSlider){
    int32_t sw,sh;la_frame_size(s.edit.aspect,0,&sw,&sh);
    const float ratio=float(sw)/sh;
    const int w=std::max(1,std::min(width-28,int((height-28)*ratio))),h=std::max(1,int(w/ratio));
    const RECT film{(width-w)/2,(height-h)/2,(width+w)/2,(height+h)/2};
    if(s.gpuPreview.paint(hwnd,width,height,film,s.edit,s.frame,s.previews,preview_transition(s)))return;
  }
  if(s.edit.source&&!s.sourceView&&!s.exporting&&!s.styleSlider&&(s.playing||s.timelineScrubbing)){
    int32_t sw,sh;la_frame_size(s.edit.aspect,0,&sw,&sh);
    const float ratio=float(sw)/sh;
    const int w=std::max(1,std::min(width-28,int((height-28)*ratio))),h=std::max(1,int(w/ratio));
    const float scale=std::min(1.f,640.f/std::max(w,h));
    request_preview(s,std::max(1,int(w*scale)),std::max(1,int(h*scale)),true);
    const Rect target((width-w)/2,(height-h)/2,w,h);
    static const auto backdrop=CreateSolidBrush(RGB(20,21,23));
    if(!s.compositionBuffer)FillRect(dc,&client,backdrop);
    else{
      const auto left=target.X,top=target.Y,right=left+target.Width,bottom=top+target.Height;
      RECT strips[]={{0,0,width,top},{0,bottom,width,height},{0,top,left,bottom},{right,top,width,bottom}};
      for(const auto& strip:strips)FillRect(dc,&strip,backdrop);
      Graphics display(dc);display.SetInterpolationMode(InterpolationModeBilinear);display.DrawImage(s.compositionBuffer.get(),target);
    }
    return;
  }
  ensure_bitmap(s.canvasBuffer,width,height);
  Graphics g(s.canvasBuffer.get());g.Clear(Color(255,20,21,23));
  if(s.edit.source){
    const int edge=14,w=width-edge*2,h=height-edge*2;
    int32_t sw,sh;la_frame_size(s.edit.aspect,0,&sw,&sh);
    const float ratio=s.sourceView?s.edit.source->ratios.at(s.page):float(sw)/float(sh);
    const int fittedW=std::max(1,std::min(w,int(h*ratio))),fittedH=std::max(1,int(fittedW/ratio));
    const RECT box{(width-fittedW)/2,(height-fittedH)/2,(width+fittedW)/2,(height+fittedH)/2};
    const Rect film(box.left,box.top,box.right-box.left,box.bottom-box.top);
    if(s.styleSlider&&!s.sourceView&&active_mark(s)){
      try{paint_style_focus(g,s,film);}catch(const AppError&){}
    }else if(s.sourceView){
      const auto viewport=viewport_box(hwnd),sheet=s.markingView.sheet(viewport,source_ratio(s));
      const auto clip=g.Save();
      g.SetClip(RectF(viewport.x,viewport.y,viewport.w,viewport.h));
      g.SetInterpolationMode(s.panning||s.drawing||s.refinePending?InterpolationModeBilinear:InterpolationModeHighQualityBicubic);
      try{update_marking_raster(s,sheet);}catch(const AppError&){}
      std::vector<LAPaint> known;
      for(size_t i=0;i<s.edit.marks.size();++i){const auto& mark=s.edit.marks[i];if(mark.page==s.page)known.push_back(page_mark(mark,mark.rect,i));}
      auto details=s.edit.extra;details.resize(s.edit.marks.size());
      LARect draft{};
      if(s.drawing){
        auto style=marking_template(s,s.tool);style.page=s.page;
        draft=mark_viewport::gesture_rect(s.markAnchor,s.markEnd,s.tool);
        details.push_back({s.nextText,s.edit.nextNumber,s.markAnchor.x,s.markAnchor.y,s.markEnd.x,s.markEnd.y,style.thickness});
        if(s.tool==LA_TEXT){details.back().fontScale=s.nextTextStyle.fontScale;details.back().strokeWidth=s.nextTextStyle.strokeWidth;details.back().strokeColor=s.nextTextStyle.strokeColor;}
        if(s.tool==LA_SPOTLIGHT)details.back().feather=s.nextSpotStyle.feather;known.push_back(page_mark(style,draft,int(details.size()-1)));
      }
      const LALayer sourceLayer{s.page,sheet,0,0};auto veil=film_veil(s.previews,std::span(&sourceLayer,1),known,details,s.edit.marks);
      std::erase_if(known,[](const LAPaint& p){return p.kind==LA_SPOTLIGHT;});
      const RectF paper(sheet.x,sheet.y,sheet.w,sheet.h);
      if(s.markingBitmap){
        try{
          if(known.empty())g.DrawImage(s.markingBitmap.get(),paper);
          else{
            auto& marked=s.previews.painted(*s.edit.source,s.page,s.markingRasterWidth,known,nullptr,details);
            g.DrawImage(&marked,paper);
          }
        }catch(const AppError&){g.DrawImage(s.markingBitmap.get(),paper);}
      }
      paint_film_veil(g,viewport,veil);
      if(!s.drawing&&active_mark(s)){
        auto box=active_mark(s)->rect;
        if(active_mark(s)->kind==LA_TEXT&&size_t(s.selectedMark)<s.edit.extra.size()){
          const auto ink=text_ink_bounds(box,s.edit.extra[s.selectedMark],source_ratio(s));const float x=std::min(ink.x,box.x),y=std::min(ink.y,box.y);
          box={x,y,std::max(ink.x+ink.w,box.x+box.w)-x,std::max(ink.y+ink.h,box.y+box.h)-y};}
        Pen sel(Color(215,116,216,163),1.f);sel.SetDashStyle(DashStyleDash);
        g.DrawRectangle(&sel,RectF(sheet.x+box.x*sheet.w-2,sheet.y+box.y*sheet.h-2,box.w*sheet.w+4,box.h*sheet.h+4));
      }
      if(s.drawing&&s.tool==0){
        Pen outline(Color(255,184,237,194),1.5f);
        g.DrawRectangle(&outline,RectF(sheet.x+draft.x*sheet.w,sheet.y+draft.y*sheet.h,draft.w*sheet.w,draft.h*sheet.h));
      }
      g.Restore(clip);
    }else{
      try{
        const bool resizing=preview_transition(s);
        const bool proxy=resizing||s.playing||s.timelineScrubbing;
        const float sample=proxy?std::min(1.f,float(resizing?640:960)/std::max(film.Width,film.Height)):1.f;
        const int cw=std::max(1,int(film.Width*sample)),ch=std::max(1,int(film.Height*sample));
        if(!s.compositionBuffer||s.previewDirty||!resizing||s.playing)request_preview(s,cw,ch,proxy);
        if(s.edit.background!=2){
          const SolidBrush base(s.edit.background==1?Color(255,233,233,229):Color(255,26,28,32));g.FillRectangle(&base,film);
        }
        if(s.edit.background==2&&!s.compositionIsProxy)checker_background(g,s,film);
        g.SetInterpolationMode(proxy?InterpolationModeBilinear:InterpolationModeHighQualityBicubic);
        if(s.compositionBuffer)g.DrawImage(s.compositionBuffer.get(),film);
      }catch(...){}
    }
  }
  if(s.exporting){
    const Color mint(255,184,237,194),muted(255,75,91,81);
    const int overlayW=std::min(260,width-24),left=(width-overlayW)/2,y=height/2+15;
    fill_round(g,left,y-47,overlayW,80,10,Color(245,40,45,42),muted);
    fill_round(g,left+14,y,overlayW-28,10,4,muted,muted);
    if(s.progress>3)fill_round(g,left+14,y,(overlayW-28)*s.progress/100.f,10,4,mint,mint);
  }
  {Graphics screen(dc);screen.DrawImage(s.canvasBuffer.get(),0,0);}
  if(s.exporting)draw_label(dc,s.font,L10(L"正在渲染    ",L"Rendering    ")+std::to_wstring(s.progress)+L"%",{width/2-115,height/2-26,width/2+112,height/2+8});
  if(!s.edit.source)draw_label(dc,s.font,L10(L"等待导入素材",L"Waiting for a document"),{width/2-86,height/2-12,width-10,height/2+12});
  else if(s.edit.pages.empty())draw_label(dc,s.font,app_locale::text(library_pages(s.edit).empty()?L"Import more assets to continue.":L"Select at least one page to preview or export."),{18,height/2-18,width-18,height/2+24});
  else if(s.sourceView){
    draw_label(dc,s.font,s.tool<0?L10(L"原页",L"Source page"):mark_name(s.tool),{12,4,width-6,34});
    draw_label(dc,s.font,L10(L"滚轮缩放 · 拖动标注 · Alt 绘制叠加 · 中键平移",L"Wheel zoom · drag mark · Alt draw over · middle-drag pan"),{12,height-30,width-6,height-1});
  }
}
HCURSOR underline_cursor(){
  static const HCURSOR cursor=[](){
    std::array<BYTE,128> andBits,xorBits{};
    andBits.fill(0xff);
    for(int y=14;y<=17;++y)for(int x=4;x<=27;++x){
      const auto i=y*4+x/8,bit=0x80>>(x%8);
      andBits[i]&=BYTE(~bit);
      if(y==14||y==17||x==4||x==27)xorBits[i]|=BYTE(bit);
    }
    return CreateCursor(GetModuleHandleW(nullptr),4,16,32,32,andBits.data(),xorBits.data());
  }();
  return cursor?cursor:LoadCursorW(nullptr,IDC_SIZEWE);
}
int hit_mark(State& s,mark_viewport::Point pt,LARect sheet){
  if(!mark_viewport::contains(sheet,pt))return -1;
  const auto intersects=[&](const LAMark& m,const MarkExtra& meta){
    auto r=m.rect;if(m.kind==LA_TEXT){auto ink=text_ink_bounds(r,meta,sheet.w/sheet.h);float x=std::min(r.x,ink.x),y=std::min(r.y,ink.y);r={x,y,std::max(r.x+r.w,ink.x+ink.w)-x,std::max(r.y+r.h,ink.y+ink.h)-y};}const float x=sheet.x+r.x*sheet.w,y=sheet.y+r.y*sheet.h,w=r.w*sheet.w,h=r.h*sheet.h,pad=7.f;
    if(m.kind==LA_ARROW||m.kind==LA_UNDERLINE){
      float x1=m.kind==LA_ARROW?sheet.x+meta.x1*sheet.w:x,y1=m.kind==LA_ARROW?sheet.y+meta.y1*sheet.h:y+h;
      float x2=m.kind==LA_ARROW?sheet.x+meta.x2*sheet.w:x+w,y2=m.kind==LA_ARROW?sheet.y+meta.y2*sheet.h:y+h;
      float dx=x2-x1,dy=y2-y1,t=std::clamp(((pt.x-x1)*dx+(pt.y-y1)*dy)/std::max(.01f,dx*dx+dy*dy),0.f,1.f);
      return std::hypot(pt.x-x1-t*dx,pt.y-y1-t*dy)<=pad+sheet.h*m.thickness/2000.f;
    }
    return pt.x>=x-pad&&pt.x<=x+w+pad&&pt.y>=y-pad&&pt.y<=y+h+pad;
  };
  s.edit.extra.resize(s.edit.marks.size());
  if(active_mark(s)&&active_mark(s)->kind!=LA_SPOTLIGHT&&intersects(*active_mark(s),s.edit.extra[s.selectedMark]))return s.selectedMark;
  // Apertures are underneath ink. Do not let a large opening steal text/arrow hits.
  for(bool light:{false,true})for(int i=int(s.edit.marks.size())-1;i>=0;--i)
    if(s.edit.marks[i].page==s.page&&(s.edit.marks[i].kind==LA_SPOTLIGHT)==light&&intersects(s.edit.marks[i],s.edit.extra[i]))return i;
  return -1;
}
void translate_mark(State& s,mark_viewport::Point to){
  if(s.dragMark<0||size_t(s.dragMark)>=s.edit.marks.size())return;
  auto& m=s.edit.marks[s.dragMark];auto& d=s.edit.extra[s.dragMark];const auto r=s.originalRect;const auto e=s.originalExtra;
  float dx=std::clamp(to.x-s.originalPoint.x,-r.x,std::max(-r.x,1.f-r.x-r.w));
  float dy=std::clamp(to.y-s.originalPoint.y,-r.y,std::max(-r.y,1.f-r.y-r.h));
  if(m.kind==LA_ARROW){dx=std::clamp(dx,-std::min(e.x1,e.x2),1-std::max(e.x1,e.x2));dy=std::clamp(dy,-std::min(e.y1,e.y2),1-std::max(e.y1,e.y2));
    d.x1=e.x1+dx;d.y1=e.y1+dy;d.x2=e.x2+dx;d.y2=e.y2+dy;m.rect=mark_viewport::gesture_rect({d.x1,d.y1},{d.x2,d.y2},LA_ARROW);}
  else m.rect={r.x+dx,r.y+dy,r.w,r.h};
  s.previewDirty=true;s.previewSnapshot.reset();InvalidateRect(s.view,nullptr,FALSE);
}
LRESULT CALLBACK child(HWND hwnd,UINT msg,WPARAM w,LPARAM l){
  const auto owner=GetParent(hwnd);
  auto* s=reinterpret_cast<State*>(GetWindowLongPtrW(owner,GWLP_USERDATA));if(!s)return DefWindowProcW(hwnd,msg,w,l);
  const bool bin=GetDlgCtrlID(hwnd)==materials;
  const bool marking=!bin&&s->sourceView&&s->edit.source;
  const auto event_point=[&](){return mark_viewport::Point{float(GET_X_LPARAM(l)),float(GET_Y_LPARAM(l))};};
  const auto mark_sheet=[&](){return s->markingView.sheet(viewport_box(hwnd),source_ratio(*s));};
  switch(msg){
  case WM_ERASEBKGND:return 1;
  case WM_PAINT:{PAINTSTRUCT p{};HDC dc=BeginPaint(hwnd,&p);if(bin)buffered(hwnd,dc,p.rcPaint,[&](HDC target){paint_grid(hwnd,*s,target);});else paint_preview(hwnd,*s,dc);EndPaint(hwnd,&p);return 0;}
  case WM_SIZE:
    if(marking){cancel_mark_drag(*s);s->markingView.clamp(viewport_box(hwnd),source_ratio(*s));schedule_mark_raster(*s);}
    else InvalidateRect(hwnd,nullptr,FALSE);return 0;
  case WM_TIMER:
    if(w==markRasterTimer){KillTimer(hwnd,markRasterTimer);s->refinePending=false;InvalidateRect(hwnd,nullptr,FALSE);return 0;}
    break;
  case WM_MOUSEWHEEL:
    if(bin){s->offset=std::max(0,s->offset+int(-GET_WHEEL_DELTA_WPARAM(w)/WHEEL_DELTA)*65);InvalidateRect(hwnd,nullptr,FALSE);return 0;}
    if(marking){
      if(s->drawing||s->panning||s->dragMark>=0)return 0;
      POINT cursor{GET_X_LPARAM(l),GET_Y_LPARAM(l)};ScreenToClient(hwnd,&cursor);
      s->markingView.magnify(mark_viewport::wheel_factor(GET_WHEEL_DELTA_WPARAM(w)),
        {float(cursor.x),float(cursor.y)},viewport_box(hwnd),source_ratio(*s));
      schedule_mark_raster(*s);return 0;
    }break;
  case WM_SETCURSOR:
    if(marking&&LOWORD(l)==HTCLIENT){
      POINT cursor{};GetCursorPos(&cursor);ScreenToClient(hwnd,&cursor);
      const mark_viewport::Point here{float(cursor.x),float(cursor.y)};
      auto shape=LoadCursorW(nullptr,IDC_ARROW);
      if(s->panning||s->dragMark>=0||(GetKeyState(VK_MENU)>=0&&hit_mark(*s,here,mark_sheet())>=0))shape=LoadCursorW(nullptr,IDC_SIZEALL);
      else if(s->drawing||(mark_viewport::contains(viewport_box(hwnd),here)&&mark_viewport::contains(mark_sheet(),here)))
        shape=s->tool<0?LoadCursorW(nullptr,IDC_HAND):s->tool==1?underline_cursor():LoadCursorW(nullptr,s->tool==4?IDC_IBEAM:IDC_CROSS);
      SetCursor(shape);return TRUE;
    }break;
  case WM_LBUTTONDOWN:
    if(!s->edit.source)return 0;
    SetFocus(hwnd);
    if(bin){
      const auto tile=grid_for(hwnd,s->thumbWidth);
      const int x=GET_X_LPARAM(l)-tile.padding,y=GET_Y_LPARAM(l)+s->offset-tile.padding;
      if(x<0||y<0)return 0;
      const int slot=y/(tile.height+tile.gap)*tile.columns+x/(tile.width+tile.gap);const auto assets=library_pages(s->edit);
      if(slot<0||size_t(slot)>=assets.size()||x/(tile.width+tile.gap)>=tile.columns)return 0;
      const int index=assets[slot],localX=x%(tile.width+tile.gap),localY=y%(tile.height+tile.gap);
      if(localX>=tile.width-29&&localX<tile.width-5&&localY>=5&&localY<29){remove_assets(*s,{index},false);return 0;}
      const bool changed=s->page!=index;s->page=index;
      if(changed){s->selectedMark=-1;s->selectedSegment=-3;}
      if(x%(tile.width+tile.gap)>=tile.width||y%(tile.height+tile.gap)>=tile.height)return 0;
      if(y%(tile.height+tile.gap)>=tile.height-28){OneEdit operation(*s);
        auto found=std::find(s->edit.pages.begin(),s->edit.pages.end(),index);
        if(found==s->edit.pages.end()){
          if(s->edit.pages.size()>=15)set_status(*s,app_locale::text(L"A preset arranges at most 15 pages; clear one first."));
          else s->edit.pages.push_back(index);
        }else s->edit.pages.erase(found);
      }else{
        s->dragSource=index;s->binMoving=false;s->binStart={GET_X_LPARAM(l),GET_Y_LPARAM(l)};SetCapture(hwnd);
        stop_play(*s);if(!s->sourceView)s->previousFrame=s->frame;
        if(!s->sourceView||changed)fit_mark_view(*s);s->sourceView=true;
      }
      synchronize(*s);return 0;
    }
    if(marking&&GetKeyState(VK_MENU)>=0){
      const auto sheet=mark_sheet();const auto pt=event_point();const int hit=hit_mark(*s,pt,sheet);
      if(hit>=0&&mark_viewport::contains(viewport_box(hwnd),pt)){
        s->selectedMark=s->selectedSegment=hit;s->tool=s->edit.marks[hit].kind;
        synchronize(*s);const auto fitted=mark_sheet();
        begin_edit(*s,Gesture::Canvas);s->originalPoint=mark_viewport::normalized(pt,fitted);s->originalRect=s->edit.marks[hit].rect;s->originalExtra=s->edit.extra[hit];s->dragMark=hit;SetCapture(hwnd);return 0;
      }
    }
    if(marking&&s->tool<0){s->panAnchor=event_point();s->panning=true;SetCapture(hwnd);return 0;}
    if(marking&&!s->panning&&s->tool>=0){
      const auto sheet=mark_sheet(),viewport=viewport_box(hwnd);const auto at=event_point();
      if(mark_viewport::contains(sheet,at)&&mark_viewport::contains(viewport,at)){
        try{update_marking_raster(*s,sheet);}catch(const AppError&){return 0;}
        begin_edit(*s,Gesture::Canvas);s->selectedMark=-1;s->selectedSegment=-3;s->markAnchor=s->markEnd=mark_viewport::normalized(at,sheet);s->drawing=true;SetCapture(hwnd);return 0;
      }
    }
    break;
  case WM_MBUTTONDOWN:
    if(marking&&!s->drawing){
      SetFocus(hwnd);s->panAnchor=event_point();s->panning=true;SetCapture(hwnd);
      SetCursor(LoadCursorW(nullptr,IDC_SIZEALL));return 0;
    }break;
  case WM_MBUTTONUP:
    if(marking&&s->panning){cancel_mark_drag(*s);InvalidateRect(hwnd,nullptr,FALSE);return 0;}break;
  case WM_MOUSEMOVE:
    if(bin&&GetCapture()==hwnd&&s->dragSource>=0){
      if(std::abs(GET_X_LPARAM(l)-s->binStart.x)>=GetSystemMetrics(SM_CXDRAG)||std::abs(GET_Y_LPARAM(l)-s->binStart.y)>=GetSystemMetrics(SM_CYDRAG))s->binMoving=true;
      if(s->binMoving)SetCursor(LoadCursorW(nullptr,IDC_SIZEALL));return 0;
    }
    if(marking&&s->dragMark>=0){translate_mark(*s,mark_viewport::normalized(event_point(),mark_sheet()));return 0;}
    if(marking&&s->panning){
      const auto at=event_point();
      s->markingView.move({at.x-s->panAnchor.x,at.y-s->panAnchor.y},viewport_box(hwnd),source_ratio(*s));
      s->panAnchor=at;InvalidateRect(hwnd,nullptr,FALSE);return 0;
    }
    if(marking&&s->drawing){
      s->markEnd=mark_viewport::normalized(event_point(),mark_sheet());InvalidateRect(hwnd,nullptr,FALSE);return 0;
    }break;
  case WM_LBUTTONUP:
    if(bin&&s->dragSource>=0){
      const int source=s->dragSource;const bool moved=s->binMoving;s->dragSource=-1;s->binMoving=false;if(GetCapture()==hwnd)ReleaseCapture();
      if(moved){
        const auto g=grid_for(hwnd,s->thumbWidth);const int x=GET_X_LPARAM(l)-g.padding,y=GET_Y_LPARAM(l)+s->offset-g.padding;
        if(x>=0&&y>=0&&x/(g.width+g.gap)<g.columns&&x%(g.width+g.gap)<g.width&&y%(g.height+g.gap)<g.height){
          int slot=y/(g.height+g.gap)*g.columns+x/(g.width+g.gap);const auto assets=library_pages(s->edit);if(slot<0||size_t(slot)>=assets.size())return 0;int index=assets[slot];auto& p=s->edit.pages;
          auto at=std::find(p.begin(),p.end(),index);if(source!=index&&at!=p.end()){OneEdit operation(*s);const auto target=at-p.begin();std::erase(p,source);p.insert(p.begin()+std::min<ptrdiff_t>(target,p.size()),source);synchronize(*s);}
        }
      }return 0;
    }
    if(marking&&s->dragMark>=0){translate_mark(*s,mark_viewport::normalized(event_point(),mark_sheet()));s->dragMark=-1;end_edit(*s,Gesture::Canvas);if(GetCapture()==hwnd)ReleaseCapture();synchronize(*s);return 0;}
    if(marking&&s->panning){cancel_mark_drag(*s);return 0;}
    if(marking&&s->drawing){
      const int mode=s->tool;const auto point=mark_viewport::normalized(event_point(),mark_sheet());
      auto rect=mark_viewport::gesture_rect(s->markAnchor,point,mode);
      if((mode==LA_TEXT||mode==LA_NUMBER)&&(rect.w<.01f||rect.h<.01f)){
        rect.h=mode==LA_NUMBER?.055f:.07f;rect.w=mode==LA_NUMBER?rect.h/source_ratio(*s):.40f;
        rect.w=std::min(1.f,rect.w);rect.x=std::clamp(s->markAnchor.x,0.f,1.f-rect.w);rect.y=std::clamp(s->markAnchor.y,0.f,1.f-rect.h);
      }
      cancel_mark_drag(*s);
      if((mode==LA_ARROW?(rect.w>.006f||rect.h>.006f):rect.w>.005f&&rect.h>(mode==LA_UNDERLINE?0.f:.005f))&&page_is_selected(*s)){
        auto mark=marking_template(*s,mode);mark.page=s->page;mark.rect=rect;
        insert_mark(*s,mark,{s->nextText,s->edit.nextNumber,s->markAnchor.x,s->markAnchor.y,point.x,point.y,mark.thickness});
        if(mode==LA_NUMBER)++s->edit.nextNumber;
        if(mode==LA_TEXT){auto& d=s->edit.extra[s->selectedMark];d.fontScale=s->nextTextStyle.fontScale;d.strokeWidth=s->nextTextStyle.strokeWidth;d.strokeColor=s->nextTextStyle.strokeColor;}
        if(mode==LA_SPOTLIGHT)s->edit.extra[s->selectedMark].feather=s->nextSpotStyle.feather;
        s->selectedSegment=s->selectedMark;
      }
      end_edit(*s,Gesture::Canvas);synchronize(*s);return 0;
    }break;
  case WM_CAPTURECHANGED:
    if(bin){s->dragSource=-1;s->binMoving=false;}
  case WM_KILLFOCUS:
    if(!bin&&(s->drawing||s->panning||s->dragMark>=0)){cancel_mark_drag(*s);end_edit(*s,Gesture::Canvas);InvalidateRect(hwnd,nullptr,FALSE);}return 0;
  case WM_GETDLGCODE:
    if(marking)return DLGC_WANTARROWS|DLGC_WANTCHARS;
    break;
  case WM_KEYDOWN:
    if(marking){
      if(w==VK_SPACE){start_pause(*s);return 0;}
      if(w==VK_DELETE){SendMessageW(s->window,WM_COMMAND,removeSelection,0);return 0;}
      if(w==VK_ESCAPE){if(s->dragMark>=0||s->drawing){cancel_mark_drag(*s);end_edit(*s,Gesture::Canvas);synchronize(*s);}else {close_mark_view(*s);synchronize(*s);}return 0;}
      if(w==VK_HOME){fit_mark_view(*s);return 0;}
      if(s->drawing||s->panning||s->dragMark>=0)return 0;
      const auto vp=viewport_box(hwnd);const auto ratio=source_ratio(*s);
      switch(w){
      case VK_LEFT:s->markingView.move({20,0},vp,ratio);break;
      case VK_RIGHT:s->markingView.move({-20,0},vp,ratio);break;
      case VK_UP:s->markingView.move({0,20},vp,ratio);break;
      case VK_DOWN:s->markingView.move({0,-20},vp,ratio);break;
      case VK_ADD:case VK_OEM_PLUS:s->markingView.magnify(1.1f,{vp.x+vp.w/2,vp.y+vp.h/2},vp,ratio);schedule_mark_raster(*s);return 0;
      case VK_SUBTRACT:case VK_OEM_MINUS:s->markingView.magnify(1.f/1.1f,{vp.x+vp.w/2,vp.y+vp.h/2},vp,ratio);schedule_mark_raster(*s);return 0;
      default:return 0;
      }
      InvalidateRect(hwnd,nullptr,FALSE);return 0;
    }
    if(w==VK_SPACE){start_pause(*s);return 0;}
    if(w==VK_LEFT||w==VK_RIGHT){stop_play(*s);s->frame+=w==VK_LEFT?-1:1;synchronize(*s);return 0;}
    break;
  }
  return DefWindowProcW(hwnd,msg,w,l);
}
bool inspector_click(State& s,int id){
  switch(id){
  case presetToggle:s.showPresets=!s.showPresets;return true;
  case styleToggle:s.showStyle=!s.showStyle;return true;
  case timingToggle:s.showTiming=!s.showTiming;return true;
  case strokeColorId:case markColor:
    if(auto* style=styled_mark(s)){
      auto* meta=style_meta(s);if(id==strokeColorId&&!meta)return true;const uint32_t value=id==strokeColorId?meta->strokeColor:shade_style(s)->color;
      static COLORREF custom[16]{};
      CHOOSECOLORW picker{sizeof(picker),s.window,nullptr,RGB(value>>24,value>>16,value>>8),custom,CC_FULLOPEN|CC_RGBINIT};
      if(ChooseColorW(&picker)){OneEdit operation(s);
        const uint32_t chosen=(uint32_t(GetRValue(picker.rgbResult))<<24)|(uint32_t(GetGValue(picker.rgbResult))<<16)
          |(uint32_t(GetBValue(picker.rgbResult))<<8)|255u;
        if(id==strokeColorId)meta->strokeColor=chosen;else set_mark_tint(s,chosen);stop_play(s);
      }
    }return true;
  case removeSelection:{
    const int i=s.selectedSegment>=0?s.selectedSegment:s.selectedMark;
    if(i>=0&&size_t(i)<s.edit.marks.size()){OneEdit operation(s);s.edit.extra.resize(s.edit.marks.size());s.edit.extra.erase(s.edit.extra.begin()+i);s.edit.marks.erase(s.edit.marks.begin()+i);s.selectedMark=-1;s.selectedSegment=-3;}
    return true;}
  case undoAction:case redoAction:undo_redo(s,id==redoAction);return true;
  case firstFrameButton:
    stop_play(s);close_mark_view(s);s.selectedMark=-1;s.selectedSegment=-3;s.frame=0;return true;
  case saveVideoId:
    if(!s.resultPath.empty()){
      const auto path=save_path(s,&s.resultPath);if(path.empty())return true;
      std::error_code error;if(!fs::copy_file(s.resultPath,path,error))throw AppError{L10(L"另存视频失败，原文件保留。",L"Save as failed. The original was kept.")};
      s.resultPath=path;set_status(s,s.resultPath.wstring());
    }return true;
  case revealId:
    if(!s.resultPath.empty()){
      PIDLIST_ABSOLUTE item=nullptr;
      const HRESULT parsed=SHParseDisplayName(s.resultPath.c_str(),nullptr,&item,0,nullptr);
      if(SUCCEEDED(parsed)){
        const HRESULT opened=SHOpenFolderAndSelectItems(item,0,nullptr,0);
        CoTaskMemFree(item);
        if(SUCCEEDED(opened))return true;
      }
      throw AppError{L10(L"在文件资源管理器中打开失败。",L"The saved video could not be shown in File Explorer.")};
    }return true;
  }
  if(id>=firstPreset&&id<firstPreset+int(s.presetCards.size())){
    OneEdit operation(s);stop_play(s);s.edit.preset=id-firstPreset;
    return true;
  }
  if(id>=firstMark){
    const bool remove=id>=firstDelete;int row=id-(remove?firstDelete:firstMark);auto list=current_marks(s);
    if(row<0||size_t(row)>=list.size())return false;const int i=list[row];
    if(remove){OneEdit edit(s);s.edit.extra.resize(s.edit.marks.size());s.edit.marks.erase(s.edit.marks.begin()+i);s.edit.extra.erase(s.edit.extra.begin()+i);
      if(s.selectedMark==i){s.selectedMark=-1;s.tool=-1;}else if(s.selectedMark>i)--s.selectedMark;
      if(s.selectedSegment==i)s.selectedSegment=-3;else if(s.selectedSegment>i)--s.selectedSegment;
    }else{enter_source(s,s.edit.marks[i].page,i);s.selectedSegment=i;s.tool=s.edit.marks[i].kind;synchronize(s);reveal_clip(s,i);SetFocus(s.view);}
    return true;
  }return false;
}
void inspector_slider(State& s,HWND slider){
  if(slider!=s.opacity&&slider!=s.weight&&slider!=s.lift&&slider!=s.hold&&slider!=s.fontScale&&slider!=s.strokeWeight&&slider!=s.feather)return;
  OneEdit operation(s,Gesture::Slider);const int value=int(SendMessageW(slider,TBM_GETPOS,0,0));
  if(slider==s.fontScale||slider==s.strokeWeight||slider==s.feather){
    if(auto* meta=style_meta(s)){if(slider==s.fontScale)meta->fontScale=value/100.f;else if(slider==s.strokeWeight)meta->strokeWidth=float(value);else meta->feather=float(value);}
  }else if(slider==s.opacity||slider==s.weight){
    if(auto* mark=styled_mark(s)){
      if(slider==s.opacity)set_mark_opacity(s,value/100.f);
      else if(mark->kind==1||mark->kind==2||mark->kind==3){mark->thickness=float(value);if(mark_selected(s)&&size_t(s.selectedMark)<s.edit.extra.size())s.edit.extra[s.selectedMark].weight=mark->thickness;}
      if(slider==s.weight)remember_style(s,*mark);
    }
  }else{
    const int headroom=std::max(0,18000-duration(s));
    if(s.selectedSegment==-1||s.selectedSegment==-2){auto sc=s.edit.scene();const int intro=la_intro(&sc);sc.mark_count=0;int old=s.selectedSegment==-1?intro:la_duration(&sc)-intro;
      auto& v=s.selectedSegment==-1?s.edit.introFrames:s.edit.outroFrames;v=std::clamp(value,1,std::min(1800,old+headroom));SendMessageW(slider,TBM_SETPOS,TRUE,v);}
    else if(auto* mark=styled_mark(s)){int& target=slider==s.lift?mark->lift:mark->hold;int low=slider==s.lift?48:0,high=slider==s.lift?300:360;
      if(mark_selected(s))high=std::min(high,std::clamp(target,low,high)+headroom);target=std::clamp(value,low,high);SendMessageW(slider,TBM_SETPOS,TRUE,target);}
    check_span_structure(s);s.timelineFrames=duration(s);s.timelineDirty=true;
  }
  stop_play(s);s.previewDirty=true;s.previewSnapshot.reset();synchronize(s,false);captions(s);
}
LRESULT CALLBACK inspector_slider_mouse(HWND slider,UINT message,WPARAM w,LPARAM l,UINT_PTR,DWORD_PTR context){
  auto& s=*reinterpret_cast<State*>(context);
  const auto set_value=[&](int x){
    RECT bounds{},thumb{};GetClientRect(slider,&bounds);
    SendMessageW(slider,TBM_GETTHUMBRECT,0,reinterpret_cast<LPARAM>(&thumb));
    const int margin=std::max(7L,(thumb.right-thumb.left)/2),available=std::max(1L,bounds.right-margin*2);
    const int min=int(SendMessageW(slider,TBM_GETRANGEMIN,0,0)),max=int(SendMessageW(slider,TBM_GETRANGEMAX,0,0));
    const int value=min+int(std::lround(float(std::clamp(x-margin,0,available))*(max-min)/available));
    if(value!=SendMessageW(slider,TBM_GETPOS,0,0)){
      SendMessageW(slider,TBM_SETPOS,TRUE,value);inspector_slider(s,slider);
    }
  };
  switch(message){
  case WM_SETCURSOR:
    if(LOWORD(l)==HTCLIENT){SetCursor(LoadCursorW(nullptr,IDC_ARROW));return TRUE;}
    break;
  case WM_LBUTTONDOWN:
    if(!IsWindowEnabled(slider))return 0;
    SetFocus(slider);begin_edit(s,Gesture::Slider);end_style_focus(s);SetCapture(slider);
    if(!s.sourceView&&s.tool<0&&active_mark(s)){
      const auto scene=s.edit.scene();
      LARect bounds{};
      if(la_marker_bounds(&scene,s.frame,s.selectedMark,&bounds)){
        stop_play(s);s.styleSlider=slider;s.styleLensFrame=s.frame;s.styleLensCrop=make_lens_crop(bounds);++s.styleLensToken;
        s.previewDirty=true;InvalidateRect(s.view,nullptr,FALSE);
      }
    }
    set_value(GET_X_LPARAM(l));return 0;
  case WM_MOUSEMOVE:
    if(GetCapture()==slider){set_value(GET_X_LPARAM(l));return 0;}
    break;
  case WM_LBUTTONUP:
    if(GetCapture()==slider){set_value(GET_X_LPARAM(l));ReleaseCapture();}
    end_edit(s,Gesture::Slider);end_style_focus(s);return 0;
  case WM_CAPTURECHANGED:case WM_CANCELMODE:case WM_KILLFOCUS:
    end_edit(s,Gesture::Slider);if(s.styleSlider==slider)end_style_focus(s);
    break;
  case WM_KEYDOWN:
    if(w==VK_ESCAPE&&(s.styleSlider==slider||GetCapture()==slider)){
      if(GetCapture()==slider)ReleaseCapture();
      end_style_focus(s);return 0;
    }break;
  case WM_SHOWWINDOW:case WM_ENABLE:case WM_NCDESTROY:
    if((!w||message==WM_NCDESTROY)&&s.styleSlider==slider)end_style_focus(s);
    break;
  }
  return DefSubclassProc(slider,message,w,l);
}
LRESULT CALLBACK main_window(HWND hwnd,UINT msg,WPARAM w,LPARAM l){
  auto* s=reinterpret_cast<State*>(GetWindowLongPtrW(hwnd,GWLP_USERDATA));
  if(msg==WM_NCCREATE){s=static_cast<State*>(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams);s->window=hwnd;SetWindowLongPtrW(hwnd,GWLP_USERDATA,reinterpret_cast<LONG_PTR>(s));}
  if(!s)return DefWindowProcW(hwnd,msg,w,l);
  try{
    switch(msg){
    case WM_CREATE:{
      s->font=make_font(hwnd);const DWORD tab=WS_TABSTOP, btn=tab|BS_OWNERDRAW;
      s->languageBox=control(*s,L"COMBOBOX",app_locale::text(L"Language"),tab|CBS_DROPDOWNLIST|CBS_OWNERDRAWFIXED|CBS_HASSTRINGS,languageId);
      for(auto name:app_locale::names)combo(s->languageBox,name);SendMessageW(s->languageBox,CB_SETITEMHEIGHT,WPARAM(-1),26);SendMessageW(s->languageBox,CB_SETCURSEL,app_locale::language,0);
      s->githubButton=control(*s,L"BUTTON",app_locale::text(L"Open source"),btn,githubId);
      s->frameLabel=control(*s,L"STATIC",L10(L"画幅比例",L"Aspect ratio"),SS_OWNERDRAW,-1);
      s->updateButton=control(*s,L"BUTTON",app_locale::text(L"Check updates"),btn,checkUpdates);
      s->allAssets=control(*s,L"BUTTON",app_locale::text(L"All"),btn,selectAllAssets);s->invertAssetsButton=control(*s,L"BUTTON",app_locale::text(L"Invert"),btn,invertAssets);s->removeAssetsButton=control(*s,L"BUTTON",app_locale::text(L"Remove"),btn,removeAssets);
      s->import=control(*s,L"BUTTON",L10(L"导入PDF/jpeg/png/svg/",L"Import PDF/jpeg/png/svg/"),btn,openPdf);
      s->zoomSlider=control(*s,TRACKBAR_CLASSW,app_locale::text(L"Thumbnail zoom"),tab|TBS_NOTICKS,zoom);
      SendMessageW(s->zoomSlider,TBM_SETRANGE,TRUE,MAKELONG(96,300));SendMessageW(s->zoomSlider,TBM_SETPOS,TRUE,s->thumbWidth);
      s->pages=control(*s,L"LiteratureCanvas",app_locale::text(L"Pages: click the footer to toggle order"),tab,materials);s->view=control(*s,L"LiteratureCanvas",app_locale::text(L"Preview"),tab,preview);
      s->aspectBox=control(*s,L"COMBOBOX",L10(L"画幅比例",L"Aspect ratio"),tab|CBS_DROPDOWNLIST|CBS_OWNERDRAWFIXED|CBS_HASSTRINGS,aspect);refresh_aspects(*s);
      s->inspector=CreateWindowExW(WS_EX_CONTROLPARENT,L"STATIC",L10(L"文献参数",L"Literature parameters"),
        WS_CHILD|WS_VISIBLE|WS_VSCROLL|WS_CLIPCHILDREN,0,0,0,0,hwnd,nullptr,GetModuleHandleW(nullptr),nullptr);
      SetWindowSubclass(s->inspector,inspector_body,1,reinterpret_cast<DWORD_PTR>(s));
      s->presetBox=control(*s,L"BUTTON",L10(L"运镜预设",L"Camera preset"),btn,presetToggle,s->inspector);
      for(size_t i=0;i<s->presetCards.size();++i){
        s->presetCards[i]=control(*s,L"BUTTON",app_locale::text(text_from_utf8(chinese?la_preset_name(i):la_preset_name_en(i)).c_str()),btn,firstPreset+i,s->inspector);
        SetWindowSubclass(s->presetCards[i],preset_card_mouse,1,reinterpret_cast<DWORD_PTR>(s));
      }
      for(int i=0;i<5;++i)s->extraTools[i]=control(*s,L"BUTTON",mark_name(i+2),btn,firstExtraTool+i);
      s->textInput=control(*s,L"EDIT",L"",tab|WS_BORDER|ES_AUTOHSCROLL,textValue);SendMessageW(s->textInput,EM_SETLIMITTEXT,2048,0);
      s->colorButton=control(*s,L"BUTTON",L10(L"标注颜色",L"Mark color"),btn,markColor);
      s->styleButton=control(*s,L"BUTTON",L10(L"不透明度",L"Opacity"),btn,styleToggle,s->inspector);
      s->timingButton=control(*s,L"BUTTON",L10(L"镜头时长",L"Shot timing"),btn,timingToggle,s->inspector);
      const auto slider=[&](int id,const wchar_t* title,int min,int max){
        const auto bar=control(*s,TRACKBAR_CLASSW,title,tab|TBS_NOTICKS,id);
        SendMessageW(bar,TBM_SETRANGE,TRUE,MAKELONG(min,max));return bar;
      };
      s->opacity=slider(opacityId,L10(L"标注不透明度",L"Mark opacity"),0,100);
      s->weight=slider(weightId,L10(L"下划线粗细",L"Underline weight"),1,12);
      SetWindowSubclass(s->opacity,inspector_slider_mouse,1,reinterpret_cast<DWORD_PTR>(s));
      SetWindowSubclass(s->weight,inspector_slider_mouse,1,reinterpret_cast<DWORD_PTR>(s));
      s->fontScale=slider(fontScaleId,L10(L"字号",L"Font scale"),25,400);s->strokeWeight=slider(strokeWeightId,L10(L"文字描边宽度",L"Text stroke width"),0,12);
      s->feather=slider(featherId,L10(L"羽化",L"Feather"),0,40);s->strokeColor=control(*s,L"BUTTON",L10(L"描边色",L"Outline"),btn,strokeColorId);
      for(auto bar:{s->fontScale,s->strokeWeight,s->feather})SetWindowSubclass(bar,inspector_slider_mouse,1,reinterpret_cast<DWORD_PTR>(s));
      for(auto& label:s->propLabels)label=control(*s,L"STATIC",L"",SS_OWNERDRAW,-1);
      s->deleteMark=control(*s,L"BUTTON",L10(L"删除",L"Delete"),btn,removeSelection);
      s->firstFrameControl=control(*s,L"BUTTON",L10(L"首帧",L"First"),btn,firstFrameButton);
      s->lift=slider(liftId,L10(L"运镜时长",L"Motion duration"),48,300);
      s->hold=slider(holdId,L10(L"停留",L"Hold"),0,360);
      s->instantFocus=control(*s,L"BUTTON",app_locale::text(L"Snap to the mark"),WS_TABSTOP|BS_AUTOCHECKBOX,instantFocusId);
      for(HWND timing:{s->lift,s->hold})SetWindowSubclass(timing,inspector_slider_mouse,1,reinterpret_cast<DWORD_PTR>(s));
      s->qualityBox=control(*s,L"COMBOBOX",app_locale::text(L"Quality"),tab|CBS_DROPDOWNLIST|CBS_OWNERDRAWFIXED|CBS_HASSTRINGS,quality);combo(s->qualityBox,L"1080");combo(s->qualityBox,L"4K");
      s->bgBox=control(*s,L"COMBOBOX",app_locale::text(L"Background"),tab|CBS_DROPDOWNLIST|CBS_OWNERDRAWFIXED|CBS_HASSTRINGS,background);for(auto t:{L10(L"深色",L"Dark"),L10(L"浅色",L"Light"),L10(L"透明通道（MOV · ProRes 4444）",L"Transparency (MOV · ProRes 4444)")})combo(s->bgBox,t);
      for(HWND box:{s->aspectBox,s->qualityBox,s->bgBox}){SendMessageW(box,CB_SETITEMHEIGHT,WPARAM(-1),26);SendMessageW(box,CB_SETCURSEL,0,0);}SendMessageW(s->bgBox,CB_SETCURSEL,2,0);
      s->markHigh=control(*s,L"BUTTON",L10(L"框选高亮",L"Highlight"),btn,highlight);s->markLine=control(*s,L"BUTTON",L10(L"画下划线",L"Underline"),btn,underline);
      s->canvasReturn=control(*s,L"BUTTON",L10(L"预览",L"Preview"),btn,returnCanvas);
      s->transport=control(*s,L"BUTTON",L10(L"播放",L"Play"),btn,play);
      s->seek=control(*s,TRACKBAR_CLASSW,L10(L"时间轴播放头",L"Timeline playhead"),tab|TBS_NOTICKS|WS_HSCROLL,timeline);
      SetWindowSubclass(s->seek,timeline_mouse,1,reinterpret_cast<DWORD_PTR>(s));initialize_track_tip(*s);
      s->exportButton=control(*s,L"BUTTON",L10(L"导出视频",L"Export video"),btn,exportId);s->cancel=control(*s,L"BUTTON",L10(L"取消导出",L"Cancel export"),btn,cancelId);
      s->status=control(*s,L"STATIC",L"",SS_LEFT|SS_NOPREFIX,statusId);
      s->reveal=control(*s,L"BUTTON",L10(L"在文件资源管理器中显示",L"Show in File Explorer"),btn,revealId);
      s->saveVideo=control(*s,L"BUTTON",L10(L"另存视频",L"Save as"),btn,saveVideoId);
      layout(*s);synchronize(*s);if(!GetEnvironmentVariableW(L"PDF_ANIMATOR_NO_UPDATE_CHECK",nullptr,0))check_updates(*s);return 0;
    }
    case WM_KEYDOWN:if(shortcut(*s,GetFocus(),w,GetKeyState(VK_CONTROL)<0,GetKeyState(VK_SHIFT)<0,GetKeyState(VK_MENU)<0))return 0;break;
    case WM_GETMINMAXINFO:{auto* i=reinterpret_cast<MINMAXINFO*>(l);i->ptMinTrackSize={900,600};return 0;}
    case WM_ENTERSIZEMOVE:s->resizingWindow=true;return 0;
    case WM_EXITSIZEMOVE:s->resizingWindow=false;s->previewDirty=true;InvalidateRect(s->view,nullptr,FALSE);return 0;
    case WM_DPICHANGED:{
      const auto* recommended=reinterpret_cast<const RECT*>(l);
      SetWindowPos(hwnd,nullptr,recommended->left,recommended->top,recommended->right-recommended->left,
        recommended->bottom-recommended->top,SWP_NOACTIVATE|SWP_NOZORDER);
      const auto previous=s->font;s->font=make_font(hwnd);
      EnumChildWindows(hwnd,[](HWND h,LPARAM param)->BOOL{SendMessageW(h,WM_SETFONT,WPARAM(param),TRUE);return TRUE;},LPARAM(s->font));
      DeleteObject(previous);s->previewDirty=s->timelineDirty=true;layout(*s);return 0;
    }
    case WM_SIZE:layout(*s);return 0;
    case WM_ERASEBKGND:return 1;
    case WM_MEASUREITEM:if(reinterpret_cast<MEASUREITEMSTRUCT*>(l)->CtlType==ODT_COMBOBOX){reinterpret_cast<MEASUREITEMSTRUCT*>(l)->itemHeight=26;return TRUE;}break;
    case WM_PAINT:{PAINTSTRUCT paint{};auto dc=BeginPaint(hwnd,&paint);buffered(hwnd,dc,paint.rcPaint,[&](HDC target){paint_shell(*s,target);});EndPaint(hwnd,&paint);return 0;}
    case WM_NOTIFY:{
      const auto* notification=reinterpret_cast<const NMHDR*>(l);
      if(notification->code==NM_CUSTOMDRAW&&(notification->idFrom==zoom||notification->idFrom==opacityId||notification->idFrom==weightId||
         notification->idFrom==liftId||notification->idFrom==holdId||notification->idFrom==fontScaleId||notification->idFrom==strokeWeightId||notification->idFrom==featherId))
        return paint_inspector_slider(*reinterpret_cast<const NMCUSTOMDRAW*>(l));
      break;
    }
    case WM_DRAWITEM:{
      const auto* item=reinterpret_cast<const DRAWITEMSTRUCT*>(l);
      if(item->CtlType==ODT_STATIC){RECT r=item->rcItem;const auto face=CreateSolidBrush(RGB(35,37,40));FillRect(item->hDC,&r,face);DeleteObject(face);
        wchar_t caption[100]{};GetWindowTextW(item->hwndItem,caption,100);r.left+=3;draw_label(item->hDC,s->font,caption,r,RGB(201,211,204));return TRUE;}
      if(item->CtlType==ODT_BUTTON){draw_button(*s,*item);return TRUE;}
      if(item->CtlType==ODT_COMBOBOX){
        if(item->itemID==UINT(-1))return TRUE;
        RECT r=item->rcItem;Graphics graphics(item->hDC);
        const bool selected=(item->itemState&ODS_SELECTED)!=0;
        const SolidBrush fill(selected?Color(255,58,78,65):Color(255,40,43,45));
        graphics.FillRectangle(&fill,r.left,r.top,int(r.right-r.left),int(r.bottom-r.top));
        const auto size=SendMessageW(item->hwndItem,CB_GETLBTEXTLEN,item->itemID,0);
        if(size>=0){std::wstring title(size+1,L'\0');SendMessageW(item->hwndItem,CB_GETLBTEXT,item->itemID,reinterpret_cast<LPARAM>(title.data()));title.resize(size);r.left+=6;draw_label(item->hDC,s->font,title,r);}
        return TRUE;
      }break;
    }
    case WM_CTLCOLORSTATIC:case WM_CTLCOLORLISTBOX:case WM_CTLCOLOREDIT:{HDC dc=reinterpret_cast<HDC>(w);SetTextColor(dc,RGB(236,236,235));SetBkMode(dc,TRANSPARENT);return static_cast<LRESULT>(GetClassLongPtrW(hwnd,GCLP_HBRBACKGROUND));}
    case WM_MOUSEMOVE:{const int x=GET_X_LPARAM(l);RECT r;GetClientRect(hwnd,&r);
      if(s->splitLeft||s->splitRight){if(s->splitLeft)s->left=x-2;else s->right=r.right-x-2;layout(*s);}
      if(s->splitLeft||s->splitRight||std::abs(x-s->left-2)<8||std::abs(x-(r.right-s->right))<8)SetCursor(LoadCursorW(nullptr,IDC_SIZEWE));return 0;}
    case WM_LBUTTONDOWN:{const int x=GET_X_LPARAM(l);RECT r;GetClientRect(hwnd,&r);s->splitLeft=std::abs(x-s->left-2)<8;s->splitRight=std::abs(x-(r.right-s->right))<8;if(s->splitLeft||s->splitRight)SetCapture(hwnd);return 0;}
    case WM_LBUTTONUP:case WM_CAPTURECHANGED:
      if(s->splitLeft||s->splitRight){s->splitLeft=s->splitRight=false;s->previewDirty=true;InvalidateRect(s->view,nullptr,FALSE);}
      if(msg==WM_LBUTTONUP)ReleaseCapture();return 0;
    case WM_HSCROLL:if(reinterpret_cast<HWND>(l)==s->zoomSlider){s->thumbWidth=int(SendMessageW(s->zoomSlider,TBM_GETPOS,0,0));InvalidateRect(s->pages,nullptr,FALSE);}else if(reinterpret_cast<HWND>(l)==s->seek){/* Custom ruler owns seeks; native trackbar end-track must not exit clip editing. */}else inspector_slider(*s,reinterpret_cast<HWND>(l));return 0;
    case WM_COMMAND:{
      const int id=LOWORD(w),notice=HIWORD(w);
      if(id==languageId&&notice==CBN_SELCHANGE){apply_language(*s,int(SendMessageW(s->languageBox,CB_GETCURSEL,0,0)));return 0;}
      if(id==githubId&&notice==BN_CLICKED){ShellExecuteW(hwnd,L"open",github_url,nullptr,nullptr,SW_SHOWNORMAL);return 0;}
      if(id==checkUpdates&&notice==BN_CLICKED){
        if(s->updateComplete&&s->updateResult.status==app_update::Status::Available){
          const auto prompt=std::wstring(app_locale::text(L"A new version is available. Open the official installer download?"))+L"\n\n"+PDF_ANIMATOR_VERSION_WIDE+L" → "+text_from_utf8(s->updateResult.latest.c_str());
          if(MessageBoxW(hwnd,prompt.c_str(),L"PDF Animator",MB_YESNO|MB_ICONINFORMATION)==IDYES){const auto link=text_from_utf8(s->updateResult.url.c_str());ShellExecuteW(hwnd,L"open",link.c_str(),nullptr,nullptr,SW_SHOWNORMAL);}
        }else check_updates(*s);return 0;
      }
      if(id==instantFocusId&&notice==BN_CLICKED){OneEdit operation(*s);s->edit.instantFocus=SendMessageW(s->instantFocus,BM_GETCHECK,0,0)==BST_CHECKED;synchronize(*s);return 0;}
      if(id==selectAllAssets&&notice==BN_CLICKED){select_assets(*s,false);return 0;}
      if(id==invertAssets&&notice==BN_CLICKED){select_assets(*s,true);return 0;}
      if(id==removeAssets&&notice==BN_CLICKED){remove_assets(*s,std::vector<int>(s->edit.pages.begin(),s->edit.pages.end()));return 0;}
      if(id==textValue){
        if(notice==EN_KILLFOCUS)end_edit(*s,Gesture::Typing);
        if(notice==EN_CHANGE&&!s->syncingText){begin_edit(*s,Gesture::Typing);std::wstring v(size_t(GetWindowTextLengthW(s->textInput))+1,L'\0');GetWindowTextW(s->textInput,v.data(),int(v.size()));v.resize(wcslen(v.c_str()));
          if(mark_selected(*s))style_meta(*s)->text=v;else if(s->tool==LA_TEXT)s->nextText=v;
          s->previewDirty=true;s->previewSnapshot.reset();InvalidateRect(s->view,nullptr,FALSE);
        }return 0;
      }
      if(notice!=BN_CLICKED&&notice!=CBN_SELCHANGE)return 0;
      if(id>=firstExtraTool&&id<firstExtraTool+5)set_mark_tool(*s,id-firstExtraTool+2);
      if(id==openPdf||id==openImages)open_source(*s,id==openImages);
      if(id==highlight||id==underline)set_mark_tool(*s,id==highlight?0:1);
      if(id==returnCanvas)close_mark_view(*s);
      if(notice==BN_CLICKED&&inspector_click(*s,id)){synchronize(*s);return 0;}
      if(id==play)start_pause(*s);
      if(id==exportId)begin_export(*s);
      if(id==cancelId){s->cancelled=true;set_status(*s,app_locale::text(L"Cancelling…"));}
      if(notice==CBN_SELCHANGE){
        const int value=int(SendMessageW(reinterpret_cast<HWND>(l),CB_GETCURSEL,0,0));
        if(value>=0){OneEdit operation(*s);stop_play(*s);if(id==aspect)s->edit.aspect=value;if(id==quality){s->edit.uhd=value;refresh_aspects(*s);}if(id==background)s->edit.background=value;}
      }
      synchronize(*s);return 0;
    }
    case WM_TIMER:
      if(w==presetTimer){
        if(s->hoveredPreset&&IsWindowVisible(s->hoveredPreset)&&IsWindowEnabled(s->hoveredPreset))InvalidateRect(s->hoveredPreset,nullptr,FALSE);
        else end_preset_hover(*s);
      }else if(w==playTimer&&s->playing){
        const auto now=std::chrono::steady_clock::now();
        const int frame=std::min(s->timelineFrames-1,s->firstFrame+int(std::chrono::duration<double>(now-s->playStarted).count()*60));
        if(frame==s->frame)return 0;
        s->frame=frame;
        if(frame==s->timelineFrames-1)stop_play(*s);
        synchronize(*s,false);
      }
      return 0;
    case updateChecked:{{std::lock_guard guard(s->updateLock);s->updateResult=std::move(s->pendingUpdate);}s->updateComplete=true;update_caption(*s);
      if(s->updateResult.status==app_update::Status::Available)set_status(*s,std::wstring(L10(L"发现新版本 ",L"Update available "))+text_from_utf8(s->updateResult.latest.c_str()));
      else set_status(*s,L10(L"已是最新版本",L"Up to date"));
      return 0;}
    case progressed:if(s->exporting&&!s->cancelled){s->progress=int(w);set_status(*s,L10(L"正在原生渲染… ",L"Rendering locally… ")+std::to_wstring(w)+L"%");InvalidateRect(s->view,nullptr,FALSE);}return 0;
    case previewComposed:
      if(auto result=s->softwarePreview.take();result&&result->sample.edit==s->previewSnapshot&&result->bitmap){
        if(result->sample.lensToken){
          if(s->styleSlider&&result->sample.lensToken==s->styleLensToken&&result->sample.frame==s->styleLensFrame){
            s->styleLensBuffer=std::move(result->bitmap);InvalidateRect(s->view,nullptr,FALSE);
          }
        }else{
          s->compositionBuffer=std::move(result->bitmap);s->previewDirty=false;s->previewFrame=result->sample.frame;
          s->compositionIsProxy=result->sample.sampling==Sampling::Interactive;
          InvalidateRect(s->view,nullptr,FALSE);
        }
      }
      return 0;
    case exported:{s->exporting=false;s->exportFinished=true;std::lock_guard lock(s->resultLock);set_status(*s,s->result);synchronize(*s);return 0;}
    case WM_CLOSE:
      if(s->exporting){s->cancelled=true;set_status(*s,app_locale::text(L"Stopping export; close again after cancellation."));return 0;}
      DestroyWindow(hwnd);return 0;
    case WM_DESTROY:s->updater.stop();stop_play(*s);end_preset_hover(*s);s->cancelled=true;s->softwarePreview.finish();if(s->worker.joinable())s->worker.join();DeleteObject(s->font);PostQuitMessage(0);return 0;
    }
  }catch(const AppError& e){if(s->status)set_status(*s,e.text);MessageBoxW(hwnd,app_locale::message(e.text).c_str(),app_locale::text(L"Literature Motion Workspace"),MB_OK|MB_ICONWARNING);return 0;}
   catch(...){MessageBoxW(hwnd,app_locale::text(L"Something went wrong in the Windows workbench."),app_locale::text(L"Literature Motion Workspace"),MB_OK|MB_ICONWARNING);return 0;}
  return DefWindowProcW(hwnd,msg,w,l);
}
bool write_report(const fs::path& filename,const std::wstring& report){
  if(fs::exists(filename))return false;int n=WideCharToMultiByte(CP_UTF8,0,report.data(),int(report.size()),nullptr,0,nullptr,nullptr);std::string bytes(n,0);WideCharToMultiByte(CP_UTF8,0,report.data(),int(report.size()),bytes.data(),n,nullptr,nullptr);
  std::ofstream f(filename,std::ios::binary);f.write("\xef\xbb\xbf",3);f.write(bytes.data(),bytes.size());return f.good();
}
int gpu_info(const fs::path& output){
  std::wostringstream info;info<<L"文献动效工作台 / Windows GPU 诊断\r\n";
  auto adapters=native_preview::hardware_adapters();if(adapters.empty())info<<L"No hardware adapter exposed by DXGI.\r\n";
  for(auto& a:adapters){DXGI_ADAPTER_DESC1 row{};if(SUCCEEDED(a->GetDesc1(&row)))info<<row.Description<<L" | PCI vendor 0x"<<std::hex<<row.VendorId<<std::dec<<L" | dedicated "<<row.DedicatedVideoMemory/(1024*1024)<<L" MiB\r\n";}
  info<<L"Installed driver supports NVENC API 11.1+: "<<(native_preview::nvenc11_available()?L"yes":L"no")<<L"\r\nH.264: NVENC when available -> Media Foundation HW -> OpenH264. No CUDA Toolkit required.\r\n";
  info<<L"Actual export route and fallback reason are shown after export. Capability detection alone is not a speed test.\r\n";
  return write_report(output,info.str())?0:1;
}
int cli(int argc,wchar_t** argv){
  if(argc!=6)return 2;
  try{
    Edit edit;edit.source=std::make_shared<Source>(std::vector<fs::path>{argv[2]});
    for(int i=0;i<std::min<size_t>(3,edit.source->ratios.size());++i)edit.pages.push_back(i);
    edit.background=std::wstring_view(argv[4])==L"alpha"?2:1;
    edit.uhd=std::wstring_view(argv[5])==L"4k";
    edit.marks.push_back({0,0,35,8,0,{.15f,.21f,.68f,.07f},0xffe14cff,.45f,3});
    std::atomic_bool cancelled{false};auto route=export_movie(edit,argv[3],cancelled,[](int){});write_report(fs::path(fs::path(argv[3]).wstring()+L".route.txt"),route);
    return 0;
  }catch(const AppError& e){std::ofstream output(fs::path(fs::path(argv[3]).wstring()+L".error.txt"));output<<std::string(e.text.begin(),e.text.end())<<'\n';return 1;}
  catch(...){return 1;}
}
}

int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,PWSTR,int show){
  load_language();
  SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32|LOAD_LIBRARY_SEARCH_APPLICATION_DIR);
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  const HRESULT com=CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED|COINIT_DISABLE_OLE1DDE);
  GdiplusStartupInput input{};ULONG_PTR token{};
  if(GdiplusStartup(&token,&input,nullptr)!=Ok)return 1;
  initialize_font_resources();
  int count{};LPWSTR* command=CommandLineToArgvW(GetCommandLineW(),&count);
  if(command&&count==3&&std::wstring_view(command[1])==L"--gpu-info"){int rc=gpu_info(command[2]);LocalFree(command);GdiplusShutdown(token);if(SUCCEEDED(com))CoUninitialize();return rc;}
  if(command&&count>=2&&std::wstring_view(command[1])==L"--render-check"){
    const int rc=cli(count,command);LocalFree(command);GdiplusShutdown(token);if(SUCCEEDED(com))CoUninitialize();return rc;
  }
  LocalFree(command);
  INITCOMMONCONTROLSEX controls{sizeof(controls),ICC_BAR_CLASSES|ICC_STANDARD_CLASSES};InitCommonControlsEx(&controls);
  const auto br=CreateSolidBrush(RGB(38,39,42));
  WNDCLASSW childClass{};childClass.lpfnWndProc=child;childClass.hInstance=instance;childClass.hCursor=LoadCursorW(nullptr,IDC_ARROW);
  childClass.lpszClassName=L"LiteratureCanvas";RegisterClassW(&childClass);
  WNDCLASSW mainClass{};mainClass.lpfnWndProc=main_window;mainClass.hInstance=instance;mainClass.hCursor=LoadCursorW(nullptr,IDC_ARROW);
  mainClass.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(1));mainClass.hbrBackground=br;mainClass.lpszClassName=L"LiteratureStudio";RegisterClassW(&mainClass);
  int rc=1;
  {
    State s;
    const auto window=CreateWindowExW(0,mainClass.lpszClassName,L10(L"文献动效工作台",L"Literature Motion Workspace"),
      WS_OVERLAPPEDWINDOW|WS_CLIPCHILDREN,CW_USEDEFAULT,CW_USEDEFAULT,1360,860,nullptr,nullptr,instance,&s);
    if(window){ShowWindow(window,show);UpdateWindow(window);MSG msg{};int status;while((status=GetMessageW(&msg,nullptr,0,0))>0){
      if(msg.message==WM_KEYDOWN&&(msg.hwnd==window||IsChild(window,msg.hwnd))&&shortcut(s,GetFocus(),msg.wParam,GetKeyState(VK_CONTROL)<0,GetKeyState(VK_SHIFT)<0,GetKeyState(VK_MENU)<0))continue;
      if(msg.message==WM_KEYDOWN&&msg.wParam==VK_TAB&&IsDialogMessageW(window,&msg))continue;
      TranslateMessage(&msg);DispatchMessageW(&msg);
    }rc=status<0?1:int(msg.wParam);}
  }
  DeleteObject(br);GdiplusShutdown(token);if(SUCCEEDED(com))CoUninitialize();return rc;
}
