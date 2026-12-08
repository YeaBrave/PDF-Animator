#include "literature_scene.h"
#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstdio>
#include <set>
#include <vector>
int main(){
 std::vector<int32_t> ids(15);std::vector<float> ratios(15,210.f/297);for(int i=0;i<15;i++)ids[i]=i;
 std::vector<LALayer> layers(15);
 for(int preset=0;preset<13;preset++)for(int aspect=0;aspect<4;aspect++){
  LAProject p{ids.data(),15,ratios.data(),15,nullptr,0,preset,aspect,0,0,0};
  auto scene=la_scene(&p,la_intro(&p),layers.data(),15,nullptr,0);
  assert(scene.layers==15);
  std::set<std::pair<int,int>> anchors;
  for(int i=0;i<scene.layers;i++){
   const auto& l=layers[i];assert(l.page>=0&&l.page<15);assert(std::isfinite(l.rect.x+l.rect.y+l.rect.w+l.rect.h+l.angle));
   assert(l.rect.w>0&&l.rect.h>0);
   anchors.emplace(std::lround(l.rect.x+l.rect.w/2),std::lround(l.rect.y+l.rect.h/2));
  }
  if(anchors.size()!=15){std::fprintf(stderr,"FAIL independent page anchors preset=%d aspect=%d unique=%zu\n",preset,aspect,anchors.size());return 1;}
  for(int j=0;j<15;j++)ratios[j]= j%3==0?.04f:j%3==1?.707f:12.f;
  scene=la_scene(&p,la_intro(&p),layers.data(),15,nullptr,0);assert(scene.layers==15);
  for(int i=0;i<scene.layers;i++)assert(std::abs(layers[i].rect.w/layers[i].rect.h-ratios[layers[i].page])<.001f);
  std::fill(ratios.begin(),ratios.end(),210.f/297);
 }
 puts("PASS: 13 native presets x 4 aspects show 15 independent page anchors and preserve mixed source ratios.");
}
