import {clamp,mix,progress,rectBounds,selectedPages,type PresetSpec,type PresetScene,type RevealProps,type RevealPage,type RevealRect} from './shared.ts';

export type FocusCue = {page:number; rect:RevealRect; start?:number; move?:number; hold?:number; highlight?:boolean};
export type PresetInput = RevealProps & {focusCues?:FocusCue[];sourceKind?:'pdf'|'image'|'image-set';sourceWidth?:number;sourceHeight?:number};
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
  const cues=cuesFor(spec,props),anchor=spec.entryEnd+.5,introEnd=anchor+.7;
  let next=introEnd;
  const windows=cues.map(cue=>{
    const start=Math.max(next,cue.start??next),move=cue.move??MOVE,hold=cue.hold??HOLD;
    next=start+move+hold;
    return {start,move,hold,end:next};
  });
  const exitDuration=spec.durationSeconds-spec.exitStart+(cues.length?.1:0);
  const exitStart=props.focusCues!==undefined?next:spec.exitStart;
  const durationSeconds=props.focusCues!==undefined?exitStart+exitDuration:spec.durationSeconds;
  return {anchor,introEnd,windows,exitStart,durationSeconds,outputFrames:Math.round(durationSeconds*60)};
}
function screenPages(scene:PresetScene):RevealPage[] {
  const c=scene.camera;
  return scene.pages.map(p=>({...p,x:960+(p.x-c.centerX)*c.scale,y:540+(p.y-c.centerY)*c.scale,
    width:p.width*c.scale,height:p.height*c.scale,shadow:p.shadow*c.scale}));
}
function focusLayout(base:RevealPage[],cue:FocusCue) {
  const target=base.find(p=>p.page===cue.page)!;
  const targetBounds=rectBounds(target,{x:0,y:0,width:1,height:1});
  const visible=base.map(page=>{
    if(page.zIndex<=target.zIndex)return page;
    const bounds=rectBounds(page,{x:0,y:0,width:1,height:1});
    const intersects=bounds.right>targetBounds.left-100&&bounds.left<targetBounds.right+100&&bounds.bottom>targetBounds.top&&bounds.top<targetBounds.bottom;
    return intersects?{...page,x:page.x-Math.max(0,bounds.right-targetBounds.left+100)}:page;
  });
  const b=rectBounds(target,cue.rect),s=Math.min(1600/target.width,1680/b.width,840/b.height);
  const cx=(b.left+b.right)/2,cy=(b.top+b.bottom)/2;
  return visible.map(page=>({...page,x:960+(page.x-cx)*s,y:540+(page.y-cy)*s,width:page.width*s,height:page.height*s,shadow:page.shadow*s}));
}
function blendPages(a:RevealPage[],b:RevealPage[],q:number) {
  return a.map((p,i)=>({...p,x:mix(p.x,b[i].x,q),y:mix(p.y,b[i].y,q),width:mix(p.width,b[i].width,q),
    height:mix(p.height,b[i].height,q),rotation:mix(p.rotation,b[i].rotation,q),shadow:mix(p.shadow,b[i].shadow,q)}));
}

export function samplePreset(spec:PresetSpec,inputTime:number,props:PresetInput,aspects:Record<number,number>):PresetScene {
  const cues=cuesFor(spec,props);
  if(!cues.length&&props.focusCues===undefined)return spec.sample(inputTime,props,aspects);
  const timing=getPresetTiming(spec,props),t=Number.isFinite(inputTime)?Math.max(0,inputTime):0;
  const baseProps={...props,focus:'reference' as const,focusCues:undefined};
  if(t<timing.introEnd){
    const a=timing.anchor-.7,d=1.4,u=clamp((t-a)/d);
    const integral=2.5*u**4-3*u**5+u**6;
    const sourceTime=t<=a?t:a+d*(u-integral);
    const scene=spec.sample(sourceTime,baseProps,aspects);
    return {...scene,highlights:[],phaseLabel:'原预设入场'};
  }
  const base=screenPages(spec.sample(timing.anchor,baseProps,aspects));
  const layouts=cues.map(c=>focusLayout(base,c));
  let index=-1;for(let i=0;i<timing.windows.length;i++)if(t>=timing.windows[i].start)index=i;
  const cue=index<0?null:cues[index],window=index<0?null:timing.windows[index];
  const local=window?t-window.start:0;
  let pages=index<0?base:blendPages(index?layouts[index-1]:base,layouts[index],settle(local/window!.move));
  const opacity=({weak:.22,medium:.38,strong:.55})[props.opacity??'medium'];
  const highlights=cue&&cue.highlight!==false?[{id:`adaptive-${index}`,page:cue.page,rect:cue.rect,progress:settle(progress(local,.6,window!.move)),opacity}]:[];
  if(t>=timing.exitStart){
    const start=screenPages(spec.sample(spec.exitStart,baseProps,aspects));
    const endTime=spec.exitStart+(timing.outputFrames-1)/60-timing.exitStart-.1;
    const end=screenPages(spec.sample(endTime,baseProps,aspects));
    const dt=t-timing.exitStart,u=clamp(dt/.2),sourceDt=dt<.2?.2*(2.5*u**4-3*u**5+u**6):dt-.1;
    const now=screenPages(spec.sample(spec.exitStart+sourceDt,baseProps,aspects));
    pages=(layouts[layouts.length-1]??base).map((p,i)=>{
      const dx=end[i].x+end[i].width/2-start[i].x-start[i].width/2,dy=end[i].y+end[i].height/2-start[i].y-start[i].height/2,len=Math.hypot(dx,dy);
      const vx=len>1?dx/len:0,vy=len>1?dy/len:1;
      const q=len>1?clamp(((now[i].x+now[i].width/2-start[i].x-start[i].width/2)*vx+(now[i].y+now[i].height/2-start[i].y-start[i].height/2)*vy)/len):settle(progress(t,timing.exitStart,timing.durationSeconds));
      const rotationSpan=end[i].rotation-start[i].rotation;
      const finalRotation=Math.abs(rotationSpan)>1e-6?end[i].rotation:p.rotation;
      const rotation=Math.abs(rotationSpan)>1e-6?mix(p.rotation,finalRotation,clamp((now[i].rotation-start[i].rotation)/rotationSpan)):p.rotation;
      const endScale=end[i].width/start[i].width,scale=now[i].width/start[i].width;
      const b=rectBounds({...p,x:p.x+p.width*(1-endScale)/2,y:p.y+p.height*(1-endScale)/2,width:p.width*endScale,height:p.height*endScale,rotation:finalRotation},{x:0,y:0,width:1,height:1});
      const distances=[Math.abs(vx)>1e-4?(vx>0?2040-b.left:b.right+120)/Math.abs(vx):Infinity,
        Math.abs(vy)>1e-4?(vy>0?1200-b.top:b.bottom+120)/Math.abs(vy):Infinity];
      const distance=Math.max(0,Math.min(...distances));
      return {...p,x:p.x+p.width*(1-scale)/2+vx*distance*q,y:p.y+p.height*(1-scale)/2+vy*distance*q,
        width:p.width*scale,height:p.height*scale,rotation};
    });
  }
  const phaseLabel=t>=timing.exitStart?'按当前预设逐页离场':cue?`切页 ${index+1}/${cues.length} · 第 ${cue.page} 页`:'原预设入场 · 等待抽页';
  return {pages,camera:origin,highlights,phaseLabel};
}
