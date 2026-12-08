// 非16:9的构图适配：纸页保持等比，稳定布局、入画距离和阅读安全区使用同一目标画布。
import {resolveLiteratureFrame} from '../../../shared/frame.mjs';
import {rectBounds,type RevealPage} from './shared.ts';
export {resolveLiteratureFrame};
export type LiteratureViewport=ReturnType<typeof resolveLiteratureFrame>;
const full={x:0,y:0,width:1,height:1};
const bands=new Set(['00003381','00005352','00006249']);
const collages=new Set(['00002592','00001458','00006690']);
const center=(p:RevealPage)=>({x:p.x+p.width/2,y:p.y+p.height/2});

function fitLayout(pages:RevealPage[],frame:LiteratureViewport){
 if(!pages.length)return pages;
 const bounds=pages.map(p=>rectBounds(p,full));
 const left=Math.min(...bounds.map(b=>b.left)),right=Math.max(...bounds.map(b=>b.right));
 const top=Math.min(...bounds.map(b=>b.top)),bottom=Math.max(...bounds.map(b=>b.bottom));
 const scale=Math.min(frame.width*.9/(right-left),frame.height*(13/15)/(bottom-top));
 const x=(left+right)/2,y=(top+bottom)/2;
 return pages.map(p=>{const c=center(p),width=p.width*scale,height=p.height*scale;
  return {...p,x:frame.width/2+(c.x-x)*scale-width/2,y:frame.height/2+(c.y-y)*scale-height/2,width,height,shadow:p.shadow*scale};
 });
}

function collagePositions(source:RevealPage[],frame:LiteratureViewport,presetId:string,width:number,height:number){
 const count=source.length,tall=frame.aspectRatio==='9:16',portrait=frame.width<frame.height;
 if(presetId==='00002592'){
  // 主说明书保中心；配页交错压在两翼，不给每张纸分配独立等大单元。
  const rows=Math.ceil((count-1)/2),dx=width*(tall?.43:portrait?.53:.89),dy=height*(tall?.42:portrait?.30:.20);
  return source.map((_,i)=>{
   if(i===0)return {x:0,y:0};
   const side=i%2?-1:1,row=Math.floor((i-1)/2);
   return {x:side*dx*(row%2?.85:1),y:(row-(rows-1)/2+side*.12)*dy};
  });
 }
 if(presetId==='00001458'){
  // 病历沿原四边铺陈方位收拢；仅压缩中心分布，不把纸页角度或比例拉直。
  const centers=source.map(center),xs=centers.map(p=>p.x),ys=centers.map(p=>p.y);
  const left=Math.min(...xs),top=Math.min(...ys),spanX=Math.max(...xs)-left,spanY=Math.max(...ys)-top;
  const spread=Math.sqrt(count/8);
  return centers.map((p,i)=>{
   let x=spanX?(p.x-left)/spanX-.5:0,y=spanY?(p.y-top)/spanY-.5:0;
   if(i>=8){
    // 原方位每8张复用；后续张轮流铺在前组外沿，而不是消失在同一张之下。
    const angle=(i%8-2+(Math.floor(i/8)-1)*.5)*Math.PI/4;
    x=Math.cos(angle)*.55;y=Math.sin(angle)*.55;
   }
   return {x:x*width*spread*(tall?.90:portrait?1.11:1.57),y:y*height*spread*(tall?1.51:portrait?1.04:.50)};
  });
 }
 // 期刊保连续错位行，短行居中；首张图页压在阵列中央而非左上角。
 const rows=Math.ceil(count/(tall?2:3)),dx=width*(tall?.68:portrait?.43:.66),dy=height*(tall?.34:portrait?.35:.15);
 const positions=Array.from({length:rows},(_,row)=>{
  const columns=Math.floor(count/rows)+(row<count%rows?1:0);
  return Array.from({length:columns},(_,col)=>({
   x:(col-(columns-1)/2+(rows===1?0:row%2?.2:-.2))*dx,y:(row-(rows-1)/2)*dy,
  }));
 }).flat();
 const front=positions.reduce((best,p,i)=>Math.hypot(p.x/width,p.y/height)<Math.hypot(positions[best].x/width,positions[best].y/height)?i:best,0);
 return [positions[front],...positions.filter((_,i)=>i!==front)];
}

export function layoutForViewport(source:RevealPage[],frame:LiteratureViewport,presetId:string):RevealPage[]{
 if(!source.length)return source;
 // The adapter is tuned for an eight-sheet deck. Freeze it there, then carry the extra sheets
 // through the same scale and translation, so adding a ninth page never reflows the first eight.
 if(source.length>8)return appendThroughFit(source,frame,presetId);
 return layoutDeck(source,frame,presetId);
}

function appendThroughFit(source:RevealPage[],frame:LiteratureViewport,presetId:string):RevealPage[]{
 const base=layoutDeck(source.slice(0,8),frame,presetId);
 const scale=base[0].width/source[0].width;
 const anchor=center(base[0]),origin=center(source[0]);
 const tx=anchor.x-origin.x*scale,ty=anchor.y-origin.y*scale;
 const extras=source.slice(8).map(p=>{const c=center(p),width=p.width*scale,height=p.height*scale;
  return {...p,x:c.x*scale+tx-width/2,y:c.y*scale+ty-height/2,width,height,shadow:p.shadow*scale};});
 return [...base,...extras];
}

function layoutDeck(source:RevealPage[],frame:LiteratureViewport,presetId:string):RevealPage[]{
 if(!source.length)return source;
 const visible=source.filter(p=>{const b=rectBounds(p,full);return b.right>0&&b.left<1920&&b.bottom>0&&b.top<1080;});
 if(visible.length!==source.length){
  const placed=layoutDeck(visible,frame,presetId),byPage=new Map(placed.map(p=>[p.page,p]));
  const scale=placed.length?placed[0].width/visible[0].width:Math.min(frame.width/1920,frame.height/1080),pad=Math.max(frame.width,frame.height)/16;
  return source.map(p=>{const shown=byPage.get(p.page);if(shown)return shown;
   const b=rectBounds(p,full),width=p.width*scale,height=p.height*scale;
   const hidden={...p,x:frame.width+pad+width,y:frame.height/2-height/2,width,height,shadow:p.shadow*scale};
   if(b.right<=0)hidden.x=-pad-width*2;
   else if(b.bottom<=0){hidden.x=frame.width/2-width/2;hidden.y=-pad-height*2;}
   else if(b.top>=1080){hidden.x=frame.width/2-width/2;hidden.y=frame.height+pad+height;}
   return hidden;
  });
 }
 const bounds=source.map(p=>rectBounds(p,full)),maxW=Math.max(...bounds.map(b=>b.width)),maxH=Math.max(...bounds.map(b=>b.height));
 const n=source.length,portrait=frame.width<frame.height;
 const scale=Math.min(frame.width*.8/maxW,frame.height*.8/maxH);
 let positions:Array<{x:number;y:number}>;
 if(presetId==='00000651'){
  // 所有者要求专利更紧凑：保原纸序/倾角，以被揭露的第二页为中心收紧55%，不摊成卡片网格。
  const anchor=center(source[Math.min(1,n-1)]);
  positions=source.map(p=>{const c=center(p);return {x:(c.x-anchor.x)*scale*.55,y:(c.y-anchor.y)*scale*.55};});
 }else if(collages.has(presetId)){
  positions=collagePositions(source,frame,presetId,maxW*scale,maxH*scale);
 }else if(bands.has(presetId)){
  positions=source.map((_,i)=>{const u=n===1?0:i/(n-1)-.5;
   return {x:u*frame.width*(portrait?.22:.5),y:u*frame.height*(portrait?.28:.08)};
  });
 }else{
  const anchor=center(source[0]);
  positions=source.map((p,i)=>{const c=center(p);
   return {x:Math.max(-frame.width*.12,Math.min(frame.width*.12,(c.x-anchor.x)*scale))+i*Math.min(12,60/Math.max(1,n-1)),
    y:Math.max(-frame.height*.12,Math.min(frame.height*.12,(c.y-anchor.y)*scale))+i*Math.min(10,50/Math.max(1,n-1))};
  });
 }
 const placed=source.map((p,i)=>{const width=p.width*scale,height=p.height*scale;
  return {...p,x:positions[i].x-width/2,y:positions[i].y-height/2,width,height,shadow:p.shadow*scale};
 });
 return fitLayout(placed,frame);
}

// 沿原入场射线放足距离，而不是只缩小原横屏位移导致纸页已在竖屏内。
export function entryForViewport(current:RevealPage[],sourceBase:RevealPage[],sourceStart:RevealPage[],target:RevealPage[],frame:LiteratureViewport){
 const pad=Math.max(frame.width,frame.height)/16;
 return current.map((page,i)=>{
  const base=sourceBase[i],start=sourceStart[i],goal=target[i],c=center(page),b=center(base),s=center(start),g=center(goal);
  const dx=s.x-b.x,dy=s.y-b.y,length=Math.hypot(dx,dy),vx=length>0?dx/length:0,vy=length>0?dy/length:1;
  const first={...goal,width:goal.width*start.width/base.width,height:goal.height*start.height/base.height,rotation:start.rotation};
  first.x=g.x-first.width/2;first.y=g.y-first.height/2;
  const bounds=rectBounds(first,full);
  const distances=[Math.abs(vx)>1e-8?(vx>0?frame.width+pad-bounds.left:bounds.right+pad)/Math.abs(vx):Infinity,
   Math.abs(vy)>1e-8?(vy>0?frame.height+pad-bounds.top:bounds.bottom+pad)/Math.abs(vy):Infinity];
  const motionScale=Math.max(goal.width/base.width,Math.max(0,Math.min(...distances))/Math.max(1,length));
  const width=goal.width*page.width/base.width,height=goal.height*page.height/base.height;
  return {...page,x:g.x+(c.x-b.x)*motionScale-width/2,y:g.y+(c.y-b.y)*motionScale-height/2,width,height,shadow:goal.shadow*page.width/base.width};
 });
}
