#pragma once

#include "literature_scene.h"
#include <algorithm>
#include <cmath>

namespace mark_viewport {
struct Point { float x{}, y{}; };
inline float wheel_factor(int delta) {
  return std::exp(float(std::clamp(delta,-480,480))*(.09531f/120.f));
}

struct View {
  float zoom{1}, x{}, y{};

  LARect sheet(LARect viewport, float ratio) const {
    if (!std::isfinite(ratio) || ratio <= 0) ratio = 1;
    const float width = std::min(viewport.w, viewport.h * ratio) * zoom;
    const float height = width / ratio;
    return {viewport.x + (viewport.w-width)/2 + x, viewport.y + (viewport.h-height)/2 + y, width, height};
  }

  void clamp(LARect viewport, float ratio) {
    const auto paper = sheet(viewport, ratio);
    const auto horizontal = std::max(0.f, (paper.w-viewport.w)/2);
    const auto vertical = std::max(0.f, (paper.h-viewport.h)/2);
    x = std::clamp(x,-horizontal,horizontal);
    y = std::clamp(y,-vertical,vertical);
  }

  void magnify(float factor, Point cursor, LARect viewport, float ratio) {
    const auto next = std::clamp(zoom*factor, .25f, 8.f);
    if (next == zoom) return;
    const auto px = cursor.x-viewport.x-viewport.w/2, py = cursor.y-viewport.y-viewport.h/2;
    x = px-(px-x)*next/zoom; y = py-(py-y)*next/zoom;
    zoom = next;
    clamp(viewport, ratio);
  }

  void move(Point delta, LARect viewport, float ratio) {
    x += delta.x; y += delta.y;
    clamp(viewport,ratio);
  }
};

inline bool contains(LARect area, Point xy) {
  return area.w>0 && area.h>0 && xy.x>=area.x && xy.y>=area.y && xy.x<=area.x+area.w && xy.y<=area.y+area.h;
}
inline Point normalized(Point xy,LARect area) {
  if(area.w<=0||area.h<=0)return {};
  return {std::clamp((xy.x-area.x)/area.w,0.f,1.f),std::clamp((xy.y-area.y)/area.h,0.f,1.f)};
}
inline LARect drag(Point anchor,Point end,bool underline) {
  const float x=std::min(anchor.x,end.x), width=std::abs(end.x-anchor.x);
  const float height=underline?std::min(anchor.y,.06f):std::abs(end.y-anchor.y);
  return {x,underline?anchor.y-height:std::min(anchor.y,end.y),width,height};
}
inline LARect gesture_rect(Point anchor,Point end,int kind) {
  auto rect=drag(anchor,end,kind==LA_UNDERLINE);
  if(kind==LA_ARROW) {
    // A stroke on the far edge needs a nonzero camera box inside the sheet, not past it.
    rect.w=std::max(.001f,rect.w); rect.h=std::max(.001f,rect.h);
    rect.x=std::clamp(rect.x,0.f,1.f-rect.w); rect.y=std::clamp(rect.y,0.f,1.f-rect.h);
  }
  return rect;
}
inline LARect visible_mark(LARect rect,bool underline,float thickness) {
  if(underline){
    const auto height=std::min(rect.h,std::clamp(thickness,1.f,12.f)/1000);
    rect.y+=rect.h-height;
    rect.h=height;
  }
  return rect;
}
inline LARect focus_sheet(LARect viewport,float ratio,LARect mark){
  if(!std::isfinite(ratio)||ratio<=0)ratio=1;
  const float fit=std::min(viewport.w,viewport.h*ratio);
  const float width=std::clamp(std::min(viewport.w*.7f/std::max(mark.w,.001f),
      viewport.h*.45f*ratio/std::max(mark.h,.001f)),fit,fit*6);
  const float height=width/ratio;
  // Focus chrome is intentionally centered on the mark (even beside the edge).
  return {viewport.x+viewport.w/2-(mark.x+mark.w/2)*width,
          viewport.y+viewport.h/2-(mark.y+mark.h/2)*height,width,height};
}
}
