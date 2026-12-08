#include "literature_scene.h"
#include <algorithm>
#include <cmath>
#include <limits>
#include <vector>

namespace {
#include "preset_poses.inc"
constexpr int widths[]{1920,1080,1440,1080}, heights[]{1080,1920,1080,1440};
constexpr const char* zh[]{"纸摞揭页","法规左摞 · 上部条款","法规右摞 · 旋退揭页","法规左摞 · 下段聚焦","资料墙 · 斜页接力","说明书 · 横排巡读","论文窄列 · 图表接入","专利散入 · 遮挡揭露","说明书拼贴 · 段落推近","病历资料 · 四边铺陈","横向资料带 · 图表特写","期刊页阵 · 中央图像","方法纸摞 · 旋转下退"};
constexpr const char* en[]{"Stack Reveal","Left Stack · Top Clauses","Right Stack · Rotating Reveal","Left Stack · Lower Focus","Document Wall · Diagonal Relay","Manual · Horizontal Scan","Narrow Article · Figure Entry","Patent Scatter · Uncover","Manual Collage · Paragraph Push-in","Medical Records · Four-edge Spread","Horizontal Spread · Figure Close-up","Journal Array · Central Image","Method Stack · Rotating Exit"};
int preset(int i){return std::clamp(i,0,12);}
int aspect(int i){return std::clamp(i,0,3);}
float unit(float n){return std::clamp(n,0.f,1.f);}
float mix(float a,float b,float t){return a+(b-a)*t;}
float settle(float n){const auto p=unit(n);return 1-std::pow(1-p,8)*(1+8*p+36*p*p);}

struct Box { float l,t,r,b; };
struct Paper { LALayer draw; int z; };
Box bounds(const LALayer& p,LARect sub={0,0,1,1}){
 const auto r=p.rect;
 const auto radians=p.angle*0.017453292519943295f;
 const auto c=std::cos(radians),s=std::sin(radians);
 const float max=std::numeric_limits<float>::max();
 Box b{max,max,-max,-max};
 for(float x:{sub.x,sub.x+sub.w})for(float y:{sub.y,sub.y+sub.h}){
  const auto px=r.x+r.w/2+(x-.5f)*r.w*c-(y-.5f)*r.h*s;
  const auto py=r.y+r.h/2+(x-.5f)*r.w*s+(y-.5f)*r.h*c;
  b={std::min(b.l,px),std::min(b.t,py),std::max(b.r,px),std::max(b.b,py)};
 }
 return b;
}

int intro_length(const LAProject& p){
 return p.intro_frames>0?std::clamp(p.intro_frames,1,1800):presetTiming[preset(p.preset)][0];
}
int outro_length(const LAProject& p){
 const auto timing=presetTiming[preset(p.preset)];
 return p.outro_frames>0?std::clamp(p.outro_frames,1,1800):timing[1]-timing[0];
}
struct Shot { const LAMark* mark; int index,start,lift,end; };
std::vector<Shot> shots(const LAProject& p,const std::vector<int>& pages){
 std::vector<Shot> result;
 if(!p.marks)return result;
 int next=intro_length(p);
 for(int i=0;i<std::min(3000,p.mark_count);++i){
  const auto& m=p.marks[i];const auto r=m.rect;
  if(m.kind<LA_HIGHLIGHT||m.kind>LA_NUMBER||!std::isfinite(r.x+r.y+r.w+r.h)||r.x<0||r.y<0||r.w<=0||r.h<=0||r.x+r.w>1.0001f||r.y+r.h>1.0001f||
     std::find(pages.begin(),pages.end(),m.page)==pages.end())continue;
  const int start=next; // Magnetic sequence: the stored order is authoritative; no hidden gaps.
  const int lift=m.lift?std::clamp(m.lift,48,300):90;
  const int hold=std::clamp(m.hold,0,360);
  next=start+lift+hold;
  result.push_back({&m,i,start,lift,next});
 }
 return result;
}
std::vector<int> page_ids(const LAProject& p){
 std::vector<int> out;
 if(!p.pages)return out;
 for(int i=0;i<p.page_count;++i){
  const auto id=p.pages[i];
  if(id>=0&&(p.ratio_count<=0||id<p.ratio_count)&&std::find(out.begin(),out.end(),id)==out.end())out.push_back(id);
 }
 return out;
}
struct Pair { const int16_t* a;const int16_t* b;float t; };
Pair samples(PoseIndex index,float frame){
 const int pitch=1+7*index.pages;
 auto row=[&](int i){return poseData+index.offset+i*pitch;};
 int lo=0,hi=index.frames-1;
 while(hi-lo>1){const int mid=(lo+hi)/2;if(row(mid)[0]<=frame)lo=mid;else hi=mid;}
 const auto a=row(lo),b=row(hi);
 return {a+1,b+1,unit((frame-a[0])/std::max(1,b[0]-a[0]))};
}
std::vector<Paper> sample(const LAProject& p,const std::vector<int>& ids,float frame){
 const int a=aspect(p.aspect),size=static_cast<int>(ids.size());
 const int count=std::min(presetCounts,size);
 const auto sample=samples(poseIndex[(preset(p.preset)*4+a)*presetCounts+count-1],frame);
 std::vector<Paper> papers;
 papers.reserve(size);
 for(int i=0;i<size;++i){
  const int j=(i%count)*7;
  const auto get=[&](int k){return mix(sample.a[j+k],sample.b[j+k],sample.t)*.25f;};
  const int id=ids[i],extra=i>=count?i/count:0;
  const float ratio=p.ratios&&id<p.ratio_count&&std::isfinite(p.ratios[id])&&p.ratios[id]>0?p.ratios[id]:210.f/297;
  const float originalWidth=get(2),nominalHeight=get(3);
  // The baked table already encodes the 9-15 continuation; never rescale a page by page count.
  const float w=originalWidth,h=w/ratio;
  const float offset=extra?std::min(92.f,extra*8.f):0;
  papers.push_back({{id,{get(0)+(originalWidth-w)/2-offset,get(1)+(nominalHeight-h)/2+offset,w,h},get(4)-std::min(extra,6)*.45f,get(5)},
    static_cast<int>(get(6)*4)-extra});
 }
 return papers;
}
std::vector<Paper> focus(const std::vector<Paper>& base,const LAMark& mark,int width,int height){
 auto result=base;
 const auto target=std::find_if(base.begin(),base.end(),[&](const Paper& p){return p.draw.page==mark.page;});
 if(target==base.end())return result;
 const auto full=bounds(target->draw),region=bounds(target->draw,mark.rect);
 const auto scale=std::min({(width*5.f/6)/target->draw.rect.w,(width*7.f/8)/std::max(1.f,region.r-region.l),(height*7.f/9)/std::max(1.f,region.b-region.t)});
 const auto cx=(region.l+region.r)/2,cy=(region.t+region.b)/2;
 for(auto& p:result){
  auto& layer=p.draw;auto& r=layer.rect;
  if(p.z>target->z){
   const auto b=bounds(layer);
   if(b.r>full.l-100&&b.l<full.r+100&&b.b>full.t&&b.t<full.b)r.x-=std::max(0.f,b.r-full.l+100);
  }
  r={width/2.f+(r.x-cx)*scale,height/2.f+(r.y-cy)*scale,r.w*scale,r.h*scale};
  layer.shadow*=scale;
 }
 return result;
}
std::vector<Paper> blend(std::vector<Paper> a,const std::vector<Paper>& b,float t){
 for(size_t i=0;i<a.size();++i){
  auto& p=a[i].draw;const auto& q=b[i].draw;
  p.rect={mix(p.rect.x,q.rect.x,t),mix(p.rect.y,q.rect.y,t),mix(p.rect.w,q.rect.w,t),mix(p.rect.h,q.rect.h,t)};
  p.angle=mix(p.angle,q.angle,t);p.shadow=mix(p.shadow,q.shadow,t);
 }
 return a;
}
void depart(std::vector<Paper>& pages,const std::vector<Paper>& base,const std::vector<Paper>& now,const std::vector<Paper>& end,int w,int h){
 for(size_t i=0;i<pages.size();++i){
  auto& p=pages[i].draw;auto& r=p.rect;
  const auto &b=base[i].draw,&n=now[i].draw,&e=end[i].draw;
  const auto cx=[](LARect a){return a.x+a.w/2;};const auto cy=[](LARect a){return a.y+a.h/2;};
  auto vx=cx(e.rect)-cx(b.rect),vy=cy(e.rect)-cy(b.rect);
  const auto len=std::hypot(vx,vy);
  if(len<.001f)continue;
  vx/=len;vy/=len;
  const auto t=unit(((cx(n.rect)-cx(b.rect))*vx+(cy(n.rect)-cy(b.rect))*vy)/len);
  const auto s=n.rect.w/b.rect.w;
  const auto targetScale=e.rect.w/b.rect.w;
  const auto currentAngle=p.angle;
  p.angle=currentAngle+(e.angle-b.angle);
  auto target=p;target.rect={cx(r)-r.w*targetScale/2,cy(r)-r.h*targetScale/2,r.w*targetScale,r.h*targetScale};
  const auto box=bounds(target);
  constexpr float inf=std::numeric_limits<float>::infinity();
  const float dx=std::abs(vx)<.0001f?inf:(vx>0?w+120-box.l:box.r+120)/std::abs(vx);
  const float dy=std::abs(vy)<.0001f?inf:(vy>0?h+120-box.t:box.b+120)/std::abs(vy);
  const auto d=std::max(0.f,std::min(dx,dy))*t;
  p.angle=currentAngle+(n.angle-b.angle);
  r={cx(r)-r.w*s/2+vx*d,cy(r)-r.h*s/2+vy*d,r.w*s,r.h*s};
 }
}
}

void la_frame_size(int32_t value,int32_t uhd,int32_t *width,int32_t *height){
 const auto a=aspect(value),s=uhd?2:1;
 if(width)*width=widths[a]*s;
 if(height)*height=heights[a]*s;
}
const char *la_preset_name(int32_t i){return zh[preset(i)];}
const char *la_preset_name_en(int32_t i){return en[preset(i)];}
int32_t la_intro(const LAProject *project){return project?intro_length(*project):0;}
int32_t la_mark_start(const LAProject *project,int32_t index){
 if(!project)return 0;
 for(const auto& shot:shots(*project,page_ids(*project)))if(shot.index==index)return shot.start;
 return 0;
}
int32_t la_duration(const LAProject *project){
 if(!project)return 0;
 const auto all=shots(*project,page_ids(*project));
 return all.empty()?intro_length(*project)+outro_length(*project):all.back().end+outro_length(*project)+(project->outro_frames>0?0:6);
}
LAScene la_scene(const LAProject *project,int32_t frame,LALayer *layers,int32_t layerCapacity,LAPaint *paints,int32_t paintCapacity){
 if(!project||!layers||layerCapacity<1)return {};
 const auto& p=*project;
 const auto ids=page_ids(p);
 if(ids.empty())return {};
 const auto intro=la_intro(project),outro=outro_length(p),length=intro+outro,a=aspect(p.aspect);
 const auto referenceIntro=presetTiming[preset(p.preset)][0],referenceEnd=presetTiming[preset(p.preset)][1];
 const int w=widths[a],h=heights[a],scale=p.uhd?2:1;
 const auto all=shots(p,ids);
 const auto end=all.empty()?length:all.back().end+outro+(p.outro_frames>0?0:6);
 frame=std::clamp(frame,0,end-1);
 // The native compositor clips the page surfaces. Blank bookends are explicit across all ratios.
 if(frame==0||frame==end-1)return {};
 int index=-1;
 for(size_t i=0;i<all.size();++i)if(all[i].start<=frame)index=static_cast<int>(i);else break;
 // Time remapping changes shot duration, never the sampled paper trajectory or source crop.
 const float referenceFrame=intro==referenceIntro&&length==referenceEnd?float(frame):
  frame<=intro?float(frame)*referenceIntro/intro:referenceIntro+float(frame-intro)*(referenceEnd-referenceIntro)/outro;
 auto current=sample(p,ids,referenceFrame);
 if(!all.empty()&&frame>=intro){
  const auto base=sample(p,ids,static_cast<float>(referenceIntro));
  if(index<0)current=base;
  else{
   const auto& s=all[index];
   const auto target=focus(base,*s.mark,w,h);
   if(frame<all.back().end){
    current=blend(index?focus(base,*all[index-1].mark,w,h):base,target,p.focus_cut?1.f:settle((frame-s.start)/static_cast<float>(s.lift)));
   }else{
    const auto f=unit((frame-all.back().end)/static_cast<float>(std::max(1,end-1-all.back().end)));
    current=target;
    depart(current,base,sample(p,ids,mix(referenceIntro,referenceEnd-1,f)),sample(p,ids,referenceEnd-1),w,h);
   }
  }
 }
 std::stable_sort(current.begin(),current.end(),[](const Paper& a,const Paper& b){return a.z<b.z;});
 // A spotlight belongs to the current page run, not every paper still in the stack.
 int spotPage=-1;float presentation=0;
 if(index>=0){
  spotPage=all[index].mark->page;
  int begin=index,after=index+1;
  while(begin>0&&all[begin-1].mark->page==spotPage)--begin;
  while(after<int(all.size())&&all[after].mark->page==spotPage)++after;
  auto smooth=[](float value){const float t=unit(value);return t*t*(3-2*t);};
  presentation=smooth((frame-all[begin].start)/15.f);
  // The first light may appear after the page run begins; fade the canvas, not the lit target.
  for(int i=0;i<=index;++i)if(all[i].mark->page==spotPage&&all[i].mark->kind==LA_SPOTLIGHT){
   presentation*=settle((frame-all[i].start-(p.focus_cut?0:36))/float(std::max(1,all[i].lift-(p.focus_cut?0:36))));
   break;
  }
  if(after<int(all.size()))presentation*=1-smooth((frame-(all[after].start-15))/15.f);
  else if(frame>=all.back().end){
   const int fade=std::max(1,std::min(15,end-1-all.back().end));
   presentation*=1-smooth((frame-all.back().end)/float(fade));
  }
 }
 int count=0,m=0;
 for (auto& x:current){
  auto& l=x.draw;const auto b=bounds(l);
  if(b.r+l.shadow+8<=0||b.l-l.shadow-8>=w||b.b+l.shadow+8<=0||b.t-l.shadow-8>=h)continue;
  if(count==layerCapacity)break;
  auto& r=l.rect;r={r.x*scale,r.y*scale,r.w*scale,r.h*scale};l.shadow*=scale;
  layers[count++]=l;
 }
 for(int i=0;paints&&i<=index&&m<paintCapacity;++i){
  const auto& shot=all[i];const auto& mark=*shot.mark;
  const int lead=p.focus_cut?0:36;
  const auto progress=settle((frame-shot.start-lead)/static_cast<float>(std::max(1,shot.lift-lead)));
  if(progress<=0||!std::isfinite(mark.opacity)||mark.opacity<=0)continue;
  auto r=mark.rect;
  if(mark.kind<=LA_UNDERLINE)r.w*=progress;
  if(mark.kind==LA_UNDERLINE){
   const auto h=std::min(r.h,std::clamp(std::isfinite(mark.thickness)?mark.thickness:3.f,1.f,12.f)/1000);
   r.y+=r.h-h;r.h=h;
  }
  paints[m++]={mark.page,r,mark.color,unit(mark.opacity)*(mark.kind>LA_UNDERLINE?progress:1.f),mark.kind,shot.index,progress,mark.kind==LA_SPOTLIGHT?(mark.page==spotPage?presentation:0.f):1.f};
 }
 return {count,m};
}
int32_t la_marker_bounds(const LAProject *project,int32_t frame,int32_t markIndex,LARect *output){
 if(!project||!output||!project->marks||markIndex<0||markIndex>=project->mark_count)return 0;
 const auto ids=page_ids(*project);
 const auto all=shots(*project,ids);
 const auto shot=std::find_if(all.begin(),all.end(),[&](const Shot& s){return s.index==markIndex;});
 if(shot==all.end()||frame<shot->start||frame>=all.back().end+outro_length(*project)+(project->outro_frames>0?-1:5))return 0;
 std::vector<LALayer> layers(ids.size());
 const auto scene=la_scene(project,frame,layers.data(),static_cast<int32_t>(layers.size()),nullptr,0);
 const auto page=std::find_if(layers.begin(),layers.begin()+scene.layers,[&](const LALayer& l){return l.page==shot->mark->page;});
 if(page==layers.begin()+scene.layers)return 0;
 int32_t w,h;
 la_frame_size(project->aspect,project->uhd,&w,&h);
 const auto box=bounds(*page,shot->mark->rect);
 const auto l=unit(box.l/w),r=unit(box.r/w),t=unit(box.t/h),b=unit(box.b/h);
 if(r<=l||b<=t)return 0;
 *output={l,t,r-l,b-t};
 return 1;
}
