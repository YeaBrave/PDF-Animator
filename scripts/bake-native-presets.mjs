// Build native camera data from the same source geometry used by the web composition.
import fs from 'node:fs/promises';
import {PRESETS} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/catalog.ts';
import {getPresetTiming,samplePreset} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/focus-scenarios.ts';
import {resolveLiteratureFrame} from '../web/features/literature-animation/core/shared/frame.mjs';
const counts=15,indices=[],data=[],names=['16:9','9:16','4:3','3:4'];
const timing=PRESETS.map(p=>{const t=getPresetTiming(p,{pages:[1],focusCues:[]});return [Math.round(t.introEnd*60),t.outputFrames];});
for(const [pi,p] of PRESETS.entries())for(const aspect of names)for(let count=1;count<=counts;count++){
 const props={pages:Array.from({length:count},(_,i)=>i+1),focusCues:[],frameAspectRatio:aspect};
 const {width,height}=resolveLiteratureFrame(props),[intro,length]=timing[pi];
 const frames=[...new Set([...Array.from({length:Math.ceil(length/2)},(_,i)=>i*2),intro,length-1])].sort((a,b)=>a-b);
 indices.push([data.length,frames.length,count]);
 for(const frame of frames){
  const scene=samplePreset(p,frame/60,props,{});data.push(frame);
  for(const id of props.pages){
   const page=scene.pages.find(q=>q.page===id);if(!page)throw Error('Missing camera page');
   const c=scene.camera;
   const values=[width/2+(page.x-c.centerX)*c.scale,height/2+(page.y-c.centerY)*c.scale,page.width*c.scale,page.height*c.scale,page.rotation,page.shadow*c.scale,page.zIndex].map((v,i)=>Math.round(v*(i===6?1:4)));
   if(values.some(v=>!Number.isFinite(v)||v>32767||v<-32768))throw Error(JSON.stringify({preset:p.id,aspect,count,frame,values}));
   data.push(...values);
  }
 }
}
let out='// Native camera trajectory data; positions and angles use quarter-unit precision.\nstruct PoseIndex { int offset,frames,pages; };\nstatic constexpr int presetCounts='+counts+';\nstatic constexpr int presetTiming[][2]={'+timing.map(a=>'{'+a.join(',')+'}').join(',')+'};\nstatic constexpr PoseIndex poseIndex[]={'+indices.map(a=>'{'+a.join(',')+'}').join(',')+'};\nstatic constexpr int16_t poseData[]={\n';
for(let i=0;i<data.length;i+=24)out+=data.slice(i,i+24).join(',')+',\n';
out+='};\n';
await fs.writeFile('desktop-native/core/src/preset_poses.inc',out);
console.log('PASS: 13 presets x 4 aspects x 1–15 source pages; '+data.length+' verified int16 values.');
