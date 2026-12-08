import test from 'node:test';import assert from 'node:assert/strict';
import {PRESETS} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/catalog.ts';
import {samplePreset,getPresetTiming} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/focus-scenarios.ts';
import {resolveLiteratureFrame} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/viewport.ts';
const ratios=['16:9','9:16','4:3','3:4'],pages=n=>Array.from({length:n},(_,i)=>i+1);
const FIELDS=['x','y','width','height','rotation','zIndex','depth','shadow','page'];

function same(a,b,where){
  for(const key of FIELDS)assert.equal(a[key],b[key],`${where} · ${key}: ${a[key]} !== ${b[key]}`);
}

test('adding pages 9-15 never moves pages 1-8',()=>{
 for(const preset of PRESETS)for(const aspect of ratios)for(let n=9;n<=15;n++){
  const timing=getPresetTiming(preset,{focusCues:[]});
  const times=[0,.2,timing.introEnd,timing.anchor,timing.exitStart,timing.durationSeconds-1/60];
  const base=preset.sample(0,{pages:pages(8)},{}),full=preset.sample(0,{pages:pages(n)},{});
  assert.equal(full.pages.length,n,`${preset.id} ${aspect} ${n} pages`);
  for(const t of times){
   const eight=preset.sample(t,{pages:pages(8),frameAspectRatio:aspect},{}).pages;
   const many=preset.sample(t,{pages:pages(n),frameAspectRatio:aspect},{}).pages;
   for(let i=0;i<8;i++)same(eight[i],many[i],`${preset.id} ${aspect} n=${n} t=${t.toFixed(3)} page ${eight[i].page}`);
  }
  void base;void full;
 }
});

test('every source page keeps a distinct anchor with a valid size in all ratios',()=>{
 for(const preset of PRESETS)for(const aspect of ratios)for(let n=9;n<=15;n++){
  const props={pages:pages(n),focusCues:[],frameAspectRatio:aspect},timing=getPresetTiming(preset,props);
  const scene=samplePreset(preset,timing.introEnd,props,{});
  assert.equal(scene.pages.length,n);assert.equal(new Set(scene.pages.map(p=>p.page)).size,n);
  const frame=resolveLiteratureFrame({frameAspectRatio:aspect}),centers=scene.pages.map(p=>[p.x+p.width/2,p.y+p.height/2]);
  const shown=scene.pages.map(p=>p.x+p.width>0&&p.y+p.height>0&&p.x<frame.width&&p.y<frame.height);
  for(let i=0;i<n;i++){
   const p=scene.pages[i];assert([p.x,p.y,p.width,p.height,p.rotation].every(Number.isFinite));assert(p.width>0&&p.height>0);
   assert(p.zIndex<i+101,`${preset.id} ${n}: page ${p.page} keeps depth order`);
   // Pages 1-8 may be a deliberate pile; every continuation page needs its own anchor.
   if(!shown[i]||i<8)continue;
   for(let j=0;j<i;j++)if(shown[j])assert(Math.hypot(centers[i][0]-centers[j][0],centers[i][1]-centers[j][1])>1,`${preset.id} ${n} ${aspect}: pages ${i} and ${j} share an anchor`);
  }
  for(const t of [0,.25,timing.introEnd*.5,timing.exitStart,timing.durationSeconds-.017]){
   const moving=samplePreset(preset,t,props,{});assert.equal(moving.pages.length,n);
   for(const p of moving.pages)assert([p.x,p.y,p.width,p.height,p.rotation].every(Number.isFinite));
  }
 }
});

test('mixed wide and tall source pages keep their true proportions',()=>{
 const aspectRatios=Object.fromEntries(pages(15).map((p,i)=>[p,[.04,.707,1,1.777,16][i%5]]));
 for(const preset of PRESETS)for(const aspect of ratios){
  const props={pages:pages(15),focusCues:[{page:15,rect:{x:.2,y:.25,width:.4,height:.12},move:.8,hold:.2}],frameAspectRatio:aspect};
  const timing=getPresetTiming(preset,props);
  for(const t of [.5,timing.introEnd,timing.windows[0].end-.01]){
   const scene=samplePreset(preset,t,props,aspectRatios);
   assert.equal(scene.pages.length,15);
   for(const p of scene.pages)assert(Math.abs(p.width/p.height-aspectRatios[p.page])<1e-7,`${preset.id} page ${p.page}`);
  }
 }
});
