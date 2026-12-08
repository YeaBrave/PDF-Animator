import {clamp,mix,progress,rectBounds,selectedPages,type PresetSpec,type PresetScene,type RevealProps,type RevealPage,type RevealRect} from './shared.ts';
import {entryForViewport,layoutForViewport,resolveLiteratureFrame,type LiteratureViewport} from './viewport.ts';
import {legacyEditorMark,type EditorMark} from '../../../shared/literature-marks.ts';

export type FocusCue = {page:number; rect:RevealRect; start?:number; move?:number; hold?:number; highlight?:boolean; mark?:EditorMark};
export type PresetInput = RevealProps & {introFrames?:number;outroFrames?:number;focusCues?:FocusCue[];cumulativeMarks?:boolean;instantFocus?:boolean;sourceKind?:'pdf'|'image'|'image-set'|'mixed';sourceWidth?:number;sourceHeight?:number};
const origin = {centerX:960,centerY:540,scale:1};
const MOVE=2.2,HOLD=.9;
// Beta(3,8): one speed peak and a long C2 settling tail, without an endpoint snap.
const settle=(u:number)=>{const p=clamp(u);return 1-(1-p)**8*(1+8*p+36*p*p);};

export function createRandomFocusCues(pages:number[],seed:number):FocusCue[] {
  const ids=[...new Set(pages.filter(p=>Number.isInteger(p)&&p>0))];
  let state=(seed>>>0)||1;
  const random=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
  for(let i=ids.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}
  return ids.slice(0,3).map((page,i)=>{
    const width=.3+random()*.22,height=.035+random()*.045;
    return {page,rect:{x:.06+random()*(.88-width),y:[.12,.43,.76][i]+random()*.08,width,height}};
  });
}
function cuesFor(spec:PresetSpec,props:PresetInput) {
  const cues=props.focusCues??[],ids=selectedPages(props,spec.defaultPages);
  if(cues.length>30)throw new Error('单次最多使用30个聚焦节点');
  for(const cue of cues){
    const r=cue.rect;
    if(!ids.includes(cue.page)||!r||![r.x,r.y,r.width,r.height].every(Number.isFinite)||r.x<0||r.y<0||r.width<=0||r.height<=0||r.x+r.width>1||r.y+r.height>1)
      throw new Error('聚焦节点须使用已选页码和页内归一化区域');
    if(cue.start!==undefined&&(!Number.isFinite(cue.start)||cue.start<0||cue.start>300))throw new Error('聚焦触发时间无效');
    if(cue.move!==undefined&&(!Number.isFinite(cue.move)||cue.move<.8||cue.move>5))throw new Error('抽页时长无效');
    if(cue.hold!==undefined&&(!Number.isFinite(cue.hold)||cue.hold<0||cue.hold>6))throw new Error('高亮停留时间无效');
    if(cue.highlight!==undefined&&typeof cue.highlight!=='boolean')throw new Error('高亮开关无效');
  }
  return cues;
}
export function getPresetTiming(spec:PresetSpec,props:PresetInput={}) {
  const cues=cuesFor(spec,props),anchor=spec.entryEnd+.5,introEnd=props.introFrames?props.introFrames/60:anchor+.7;
  let next=introEnd;
  const windows=cues.map(cue=>{
    const start=Math.max(next,cue.start??next),move=cue.move??MOVE,hold=cue.hold??HOLD;
    next=start+move+hold;
    return {start,move,hold,end:next};
  });
  const exitDuration=props.outroFrames?props.outroFrames/60:spec.durationSeconds-spec.exitStart+(cues.length?.1:0);
  const exitStart=props.focusCues!==undefined?next:spec.exitStart;
  const durationSeconds=props.focusCues!==undefined?exitStart+exitDuration:spec.durationSeconds;
  return {anchor,introEnd,windows,exitStart,durationSeconds,outputFrames:Math.round(durationSeconds*60)};
}
function screenPages(scene:PresetScene):RevealPage[] {
  const c=scene.camera;
  return scene.pages.map(p=>({...p,x:960+(p.x-c.centerX)*c.scale,y:540+(p.y-c.centerY)*c.scale,
    width:p.width*c.scale,height:p.height*c.scale,shadow:p.shadow*c.scale}));
}
function focusLayout(base:RevealPage[],cue:FocusCue,frame:LiteratureViewport) {
  const target=base.find(p=>p.page===cue.page)!;
  const targetBounds=rectBounds(target,{x:0,y:0,width:1,height:1});
  const visible=base.map(page=>{
    if(page.zIndex<=target.zIndex)return page;
    const bounds=rectBounds(page,{x:0,y:0,width:1,height:1});
    const intersects=bounds.right>targetBounds.left-100&&bounds.left<targetBounds.right+100&&bounds.bottom>targetBounds.top&&bounds.top<targetBounds.bottom;
    return intersects?{...page,x:page.x-Math.max(0,bounds.right-targetBounds.left+100)}:page;
  });
  const b=rectBounds(target,cue.rect),s=Math.min((frame.width*5/6)/target.width,(frame.width*7/8)/b.width,(frame.height*7/9)/b.height);
  const cx=(b.left+b.right)/2,cy=(b.top+b.bottom)/2;
  return visible.map(page=>({...page,x:frame.width/2+(page.x-cx)*s,y:frame.height/2+(page.y-cy)*s,width:page.width*s,height:page.height*s,shadow:page.shadow*s}));
}
function blendPages(a:RevealPage[],b:RevealPage[],q:number) {
  return a.map((p,i)=>({...p,x:mix(p.x,b[i].x,q),y:mix(p.y,b[i].y,q),width:mix(p.width,b[i].width,q),
    height:mix(p.height,b[i].height,q),rotation:mix(p.rotation,b[i].rotation,q),shadow:mix(p.shadow,b[i].shadow,q)}));
}


function exitFromSource(pages:RevealPage[],start:RevealPage[],end:RevealPage[],now:RevealPage[],frame:LiteratureViewport,fallback:number){
  return pages.map((p,i)=>{
    const dx=end[i].x+end[i].width/2-start[i].x-start[i].width/2,dy=end[i].y+end[i].height/2-start[i].y-start[i].height/2,len=Math.hypot(dx,dy);
    const vx=len>1?dx/len:0,vy=len>1?dy/len:1;
    const q=len>1?clamp(((now[i].x+now[i].width/2-start[i].x-start[i].width/2)*vx+(now[i].y+now[i].height/2-start[i].y-start[i].height/2)*vy)/len):fallback;
    const rotationSpan=end[i].rotation-start[i].rotation;
    const finalRotation=Math.abs(rotationSpan)>1e-6?end[i].rotation:p.rotation;
    const rotation=Math.abs(rotationSpan)>1e-6?mix(p.rotation,finalRotation,clamp((now[i].rotation-start[i].rotation)/rotationSpan)):p.rotation;
    const endScale=end[i].width/start[i].width,scale=now[i].width/start[i].width;
    const b=rectBounds({...p,x:p.x+p.width*(1-endScale)/2,y:p.y+p.height*(1-endScale)/2,width:p.width*endScale,height:p.height*endScale,rotation:finalRotation},{x:0,y:0,width:1,height:1});
    const distances=[Math.abs(vx)>1e-4?(vx>0?frame.width+120-b.left:b.right+120)/Math.abs(vx):Infinity,
      Math.abs(vy)>1e-4?(vy>0?frame.height+120-b.top:b.bottom+120)/Math.abs(vy):Infinity];
    const distance=Math.max(0,Math.min(...distances));
    return {...p,x:p.x+p.width*(1-scale)/2+vx*distance*q,y:p.y+p.height*(1-scale)/2+vy*distance*q,width:p.width*scale,height:p.height*scale,rotation};
  });
}
function sampleLegacyViewport(spec:PresetSpec,inputTime:number,props:PresetInput,aspects:Record<number,number>,frame:LiteratureViewport):PresetScene{
  const t=Number.isFinite(inputTime)?Math.max(0,inputTime):0,anchor=spec.entryEnd+.5;
  const sample=(time:number)=>spec.sample(time,props,aspects);
  const sourceBase=screenPages(sample(anchor)),sourceStart=screenPages(sample(0)),base=layoutForViewport(sourceBase,frame,spec.id);
  const mapPages=(scene:PresetScene)=>entryForViewport(screenPages(scene),sourceBase,sourceStart,base,frame);
  const read=sample(spec.readStart),focus=read.highlights[0];
  let reading:RevealPage[]|undefined;
  if(focus){
    const rectangles=read.highlights.filter(h=>h.page===focus.page).map(h=>h.rect);
    const x=Math.min(...rectangles.map(r=>r.x)),y=Math.min(...rectangles.map(r=>r.y));
    const right=Math.max(...rectangles.map(r=>r.x+r.width)),bottom=Math.max(...rectangles.map(r=>r.y+r.height));
    const readPages=screenPages(read);
    reading=focusLayout(base.map((p,i)=>({...p,rotation:readPages[i].rotation})),{page:focus.page,rect:{x,y,width:right-x,height:bottom-y}},frame);
  }
  const beforeExit=(time:number)=>{
    const source=sample(time);
    let pages=mapPages(source);
    if(reading&&focus&&time>=spec.focusStart){
      const beginning=sample(spec.focusStart),a=screenPages(beginning),b=screenPages(read),current=screenPages(source);
      const index=source.pages.findIndex(p=>p.page===focus.page),width=b[index].width-a[index].width;
      const dx=b[index].x-a[index].x,dy=b[index].y-a[index].y,length=dx*dx+dy*dy;
      const q=Math.abs(width)>1e-6?clamp((current[index].width-a[index].width)/width):length>1e-6?clamp(((current[index].x-a[index].x)*dx+(current[index].y-a[index].y)*dy)/length):settle(progress(time,spec.focusStart,spec.readStart));
      pages=blendPages(mapPages(beginning),reading,q);
    }
    return {...source,pages,camera:{centerX:frame.width/2,centerY:frame.height/2,scale:1}};
  };
  if(t<spec.exitStart)return beforeExit(t);
  const endTime=(getPresetTiming(spec,props).outputFrames-1)/60;
  const source=sample(t),start=screenPages(sample(spec.exitStart)),end=screenPages(sample(endTime)),now=screenPages(source);
  return {...source,pages:exitFromSource(beforeExit(spec.exitStart).pages,start,end,now,frame,settle(progress(t,spec.exitStart,endTime))),camera:{centerX:frame.width/2,centerY:frame.height/2,scale:1}};
}

export function samplePreset(spec:PresetSpec,inputTime:number,props:PresetInput,aspects:Record<number,number>):PresetScene {
  const cues=cuesFor(spec,props),frame=resolveLiteratureFrame(props),adaptive=frame.aspectRatio!=='16:9'||spec.id==='00000651';
  if(!cues.length&&props.focusCues===undefined)return adaptive?sampleLegacyViewport(spec,inputTime,props,aspects,frame):spec.sample(inputTime,props,aspects);
  const timing=getPresetTiming(spec,props),t=Number.isFinite(inputTime)?Math.max(0,inputTime):0;
  const baseProps={...props,focus:'reference' as const,focusCues:undefined};
  if(t<timing.introEnd){
    const referenceT=props.introFrames?t*(timing.anchor+.7)/timing.introEnd:t;
    const a=timing.anchor-.7,d=1.4,u=clamp((referenceT-a)/d);
    const integral=2.5*u**4-3*u**5+u**6;
    const sourceTime=referenceT<=a?referenceT:a+d*(u-integral);
    const scene=spec.sample(sourceTime,baseProps,aspects);
    if(!adaptive)return {...scene,highlights:[],phaseLabel:'原预设入场'};
    const sourceBase=screenPages(spec.sample(timing.anchor,baseProps,aspects));
    const target=layoutForViewport(sourceBase,frame,spec.id);
    return {...scene,pages:entryForViewport(screenPages(scene),sourceBase,screenPages(spec.sample(0,baseProps,aspects)),target,frame),camera:{centerX:frame.width/2,centerY:frame.height/2,scale:1},highlights:[],phaseLabel:'原预设入场'};
  }
  const sourceBase=screenPages(spec.sample(timing.anchor,baseProps,aspects));
  const base=adaptive?layoutForViewport(sourceBase,frame,spec.id):sourceBase;
  const layouts=cues.map(c=>focusLayout(base,c,frame));
  let index=-1;for(let i=0;i<timing.windows.length;i++)if(t>=timing.windows[i].start)index=i;
  const cue=index<0?null:cues[index],window=index<0?null:timing.windows[index];
  const local=window?t-window.start:0;
  // Instant focus snaps the camera onto the mark at the first frame of its window, then draws.
  const instant=props.instantFocus===true;
  let pages=index<0?base:blendPages(index?layouts[index-1]:base,layouts[index],instant?1:settle(local/window!.move));
  const opacity=legacyEditorMark(props.opacity).opacity/100,highlights:PresetScene['highlights']=[];
  // Marks are a projection of the timeline, not playback history; seeking or deletion simply recomputes them.
  for(let i=props.cumulativeMarks?0:index;i>=0&&i<=index;i++){
    const item=cues[i],mark=item.mark;
    if(item.highlight===false)continue;
    highlights.push({id:`adaptive-${i}`,page:item.page,rect:item.rect,
      progress:i===index?(instant?settle(progress(local,0,Math.max(.18,window!.move))):settle(progress(local,.6,window!.move))):1,
      opacity:mark?mark.opacity/100:opacity,...(mark?{mark}:{})});
  }
  if(t>=timing.exitStart){
    const start=screenPages(spec.sample(spec.exitStart,baseProps,aspects));
    const refDuration=spec.durationSeconds-spec.exitStart+(cues.length?.1:0);
    const referenceLast=props.outroFrames?(Math.round((timing.exitStart+refDuration)*60)-1)/60-timing.exitStart:(timing.outputFrames-1)/60-timing.exitStart;
    const endTime=props.outroFrames?spec.exitStart+referenceLast-.1:spec.exitStart+(timing.outputFrames-1)/60-timing.exitStart-.1;
    const end=screenPages(spec.sample(endTime,baseProps,aspects));
    const dt=props.outroFrames?(props.outroFrames===1?referenceLast:clamp((t*60-Math.round(timing.exitStart*60))/(props.outroFrames-1))*referenceLast):t-timing.exitStart,u=clamp(dt/.2),sourceDt=dt<.2?.2*(2.5*u**4-3*u**5+u**6):dt-.1;
    const now=screenPages(spec.sample(spec.exitStart+sourceDt,baseProps,aspects));
    pages=exitFromSource(layouts[layouts.length-1]??base,start,end,now,frame,settle(progress(t,timing.exitStart,timing.durationSeconds)));
  }
  const phaseLabel=t>=timing.exitStart?'按当前预设逐页离场':cue?`切页 ${index+1}/${cues.length} · 第 ${cue.page} 页`:'原预设入场 · 等待抽页';
  return {pages,camera:adaptive?{centerX:frame.width/2,centerY:frame.height/2,scale:1}:origin,highlights,phaseLabel};
}
