import test from 'node:test';import assert from 'node:assert/strict';
import {PRESETS} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/catalog.ts';
import {samplePreset,getPresetTiming} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/focus-scenarios.ts';
import {resolveLiteratureFrame} from '../web/features/literature-animation/core/shared/frame.mjs';
const ratios=['16:9','9:16','4:3','3:4'],pages=n=>Array.from({length:n},(_,i)=>i+1);
test('every preset arranges source pages 9 through 15 independently in every output ratio',()=>{
 for(const preset of PRESETS)for(const aspect of ratios)for(let n=9;n<=15;n++){
  const props={pages:pages(n),focusCues:[],frameAspectRatio:aspect},timing=getPresetTiming(preset,props),scene=samplePreset(preset,timing.introEnd,props,{});
  assert.equal(scene.pages.length,n);assert.equal(new Set(scene.pages.map(p=>p.page)).size,n);
  const centers=scene.pages.map(p=>[p.x+p.width/2,p.y+p.height/2]);
  for(let i=0;i<n;i++){
   const p=scene.pages[i];assert([p.x,p.y,p.width,p.height,p.rotation].every(Number.isFinite));assert(p.width>0&&p.height>0);
   for(let j=0;j<i;j++)assert(Math.hypot(centers[i][0]-centers[j][0],centers[i][1]-centers[j][1])>1,'Each page needs its own anchor');
  }
  for(const t of [0,.25,timing.introEnd*.5,timing.exitStart,timing.durationSeconds-.017]){
   const moving=samplePreset(preset,t,props,{});assert.equal(moving.pages.length,n);
   for(const p of moving.pages)assert([p.x,p.y,p.width,p.height,p.rotation].every(Number.isFinite));
  }
 }
});
test('mixed wide/tall source pages keep their true proportions through entrance and focus',()=>{
 const aspectRatios=Object.fromEntries(pages(15).map((p,i)=>[p,[.04,.707,1,1.777,16][i%5]]));
 for(const preset of PRESETS)for(const aspect of ratios){
  const props={pages:pages(15),focusCues:[{page:15,rect:{x:.2,y:.25,width:.4,height:.12},move:.8,hold:.2}],frameAspectRatio:aspect};
  const timing=getPresetTiming(preset,props);
  for(const t of [.5,timing.introEnd,timing.windows[0].end-.01]){
   const scene=samplePreset(preset,t,props,aspectRatios);
   assert.equal(scene.pages.length,15);
   for(const p of scene.pages)assert(Math.abs(p.width/p.height-aspectRatios[p.page])<1e-7);
  }
 }
});
