/** @jsxRuntime automatic @jsxImportSource react */
// The upstream component owns all handles, time scale, scrolling, snapping and cursor interactions.
import {createRef} from 'react';import {createRoot} from 'react-dom/client';
import {Timeline,type TimelineState} from '@xzdarcy/react-timeline-editor';
import '@xzdarcy/react-timeline-editor/dist/react-timeline-editor.css';
import './magnetic-timeline.css';
import {locale,tr} from './workstation-language';
export type MagneticClip={id:string;start:number;end:number;kind:string;title:string;detail:string;selected:boolean};
type ClipChange={id:string;start:number;end:number;mode:'move'|'left'|'right'};
const startLeft=10;
export function attachMagneticTimeline(node:HTMLElement,cb:{seek:(f:number)=>void;select:(id:string)=>void;begin:(id:string)=>void;propose:(c:ClipChange)=>MagneticClip[];finish:(cancel:boolean)=>void}){
 const root=createRoot(node),ref=createRef<TimelineState>();
 let lastDragEnd=-1000;let clips:MagneticClip[]=[],locked=false,dead=false,frame=0,width=0,scaleWidth=100,draws=0,scrubbing=false;
 const paint=(items:MagneticClip[])=>{for(const c of items){
  const label=Array.from(node.querySelectorAll<HTMLElement>('[data-mag-clip]')).find(el=>el.dataset.magClip===c.id),el=label?.closest<HTMLElement>('.timeline-editor-action');if(!el)continue;
  el.style.setProperty('--mag-left',(startLeft+c.start/60*scaleWidth)+'px');el.style.setProperty('--mag-width',((c.end-c.start)/60*scaleWidth)+'px');
 }node.classList.add('mag-dragging');};
 function begin(id:string){if(locked)return;locked=true;cb.begin(id);}
 function live(id:string,a:number,b:number,mode:ClipChange['mode']){if(!locked)return;paint(cb.propose({id,start:Math.round(a*60),end:Math.round(b*60),mode}));}
 function finish(cancel=false){if(!locked||dead)return;locked=false;lastDragEnd=performance.now();cb.finish(cancel);queueMicrotask(draw);requestAnimationFrame(()=>{if(!locked)node.classList.remove('mag-dragging');});}
 const cursor=(t:number)=>{if(!clips.length)return;frame=Math.max(0,Math.min((clips.at(-1)?.end??1)-1,Math.round(t*60)));cb.seek(frame);};
 function draw(){if(dead||locked)return;draws++;const duration=(clips.at(-1)?.end??60)/60;
  scaleWidth=Math.max(100,Math.min(195,(width-2*startLeft)/Math.max(1,duration)));
  const rows=[{id:'shots',actions:clips.map(c=>({id:c.id,start:c.start/60,end:c.end/60,effectId:c.kind,selected:c.selected,movable:c.kind!=='intro'&&c.kind!=='outro',flexible:true}))}];
  const effects=Object.fromEntries(clips.map(c=>[c.kind,{id:c.kind,name:c.detail}]));
  root.render(<Timeline ref={ref} style={{width:'100%',height:'100%'}} editorData={rows} effects={effects} rowHeight={46} scale={1} scaleWidth={scaleWidth} scaleSplitCount={60}
   startLeft={startLeft} minScaleCount={Math.max(1,Math.ceil((width-startLeft)/scaleWidth))} maxScaleCount={Math.max(20,Math.ceil(duration)+31)}
   gridSnap dragLine autoScroll disableDrag={!clips.length} autoReRender={false} onChange={()=>false}
   getScaleRender={s=><span>{s}s</span>}
   getActionRender={a=>{const c=clips.find(v=>v.id===a.id);return c?<div className="mag-clip-label" data-mag-clip={c.id} data-start={c.start} data-end={c.end} data-kind={c.kind} title={c.title+' · '+c.detail+' — '+(locale.value==='zh'?'拖动边缘调整时长'+(c.kind==='intro'||c.kind==='outro'?'':'；拖动片段调整顺序'):tr('Drag an edge to retime')+(c.kind==='intro'||c.kind==='outro'?'':' · '+tr('Drag the clip to reorder')))} aria-label={c.title+' · '+c.detail}
    role="button" tabIndex={0} aria-pressed={c.selected} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();cb.select(c.id);}}}>
    <strong>{c.title}</strong><span>{c.detail}</span></div>:null;}}
   onClickActionOnly={(_,x)=>cb.select(x.action.id)}
   onClickRow={(e,v)=>{if(!locked&&performance.now()-lastDragEnd>180&&!(e.target as Element).closest('.timeline-editor-action'))cursor(v.time);}}
   onClickTimeArea={t=>{cursor(t);return true;}}
   onCursorDragStart={()=>{scrubbing=true;}} onCursorDrag={cursor} onCursorDragEnd={t=>{scrubbing=false;cursor(t);}}
   onActionMoveStart={x=>begin(x.action.id)} onActionMoving={x=>live(x.action.id,x.start,x.end,'move')} onActionMoveEnd={x=>{live(x.action.id,x.start,x.end,'move');finish();}}
   onActionResizeStart={x=>begin(x.action.id)} onActionResizing={x=>live(x.action.id,x.start,x.end,x.dir)} onActionResizeEnd={x=>{live(x.action.id,x.start,x.end,x.dir);finish();}}/>);
  const token=draws;requestAnimationFrame(()=>{if(!dead&&token===draws&&!scrubbing)ref.current?.setTime(frame/60);});
 }
 const measure=()=>{width=node.clientWidth;draw();};const observer=new ResizeObserver(measure);observer.observe(node);
 const abort=()=>finish(true);window.addEventListener('blur',abort);node.addEventListener('pointercancel',abort);
 return {update(items:MagneticClip[]){clips=items;draw();},setTime(f:number){frame=f;if(!scrubbing)ref.current?.setTime(f/60);},dispose(){dead=true;observer.disconnect();window.removeEventListener('blur',abort);node.removeEventListener('pointercancel',abort);root.unmount();}};
}
