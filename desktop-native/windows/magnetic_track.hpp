#pragma once
#include <algorithm>
#include <cmath>
#include <span>
#include <vector>
// Native adaptation of xzdarcy/react-timeline-editor's row_rnd resize adsorption
// and edit_area insertion-line targeting (4148f4a837dd767ea66807560d05bc7b65c7e578).
// Copyright (c) 2021 zdarcy. MIT; see third-party/ReactTimelineEditor-LICENSE.txt.
namespace magnetic_track {
inline int snap_edge(int candidate,std::span<const int> assists,float pixelsPerFrame,float threshold=6.f){
 int snap=candidate;float distance=threshold;
 for(int marker:assists){const float d=std::abs(marker-candidate)*pixelsPerFrame;if(d<distance){distance=d;snap=marker;}}return snap;
}
template<class Spans> int insertion(const Spans& clips,int pointer){
 for(const auto& clip:clips){if(clip.id<0)continue;if(pointer<clip.a)return clip.id;
   if(pointer<=clip.b)return std::abs(pointer-clip.a)<std::abs(clip.b-pointer)?clip.id:clip.id+1;}
 for(auto i=clips.rbegin();i!=clips.rend();++i)if(i->id>=0)return i->id+1;
 return 0;
}
}
