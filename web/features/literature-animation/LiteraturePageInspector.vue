<!-- 文献原页框选：视图缩放/平移仅留本组件，业务区域始终为原页归一化坐标。 -->
<script setup lang="ts">
import {ui} from './workstation-language';
import {computed, useId, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch,type CSSProperties} from 'vue';
import {clampPan, fitScale, zoomOffset} from '@/shared/viewport-geometry';
import {resolveEditorMark,type EditorMark,type EditorProject,type EditorShot} from './core/shared/literature-v3.mjs';
import {canvasSpotSvg,type Spot} from './core/src/templates/LiteraturePresets/spotlight-canvas';
import {editorMarkRect,markSvgMarkup} from './core/shared/literature-marks.ts';
import type {HighlightRect} from './core/shared/literature.mjs';
import type {LiteratureSession} from './source';
import {pagePoint, pageRenderWidth, underlineFocusRect} from './selection-viewport';
import PageCanvas from './PageCanvas.vue';

const props=withDefaults(defineProps<{session:LiteratureSession;page:number;armed?:boolean;selectedId?:string;shots:readonly EditorShot[];mark:EditorMark;legacyOpacity:EditorProject['opacity']}>(),{armed:true});
const emit=defineEmits<{close:[];play:[];select:[id:string];move:[id:string,rect:HighlightRect];add:[rect:HighlightRect,mark:EditorMark]}>();
const viewport=ref<HTMLElement>(),hit=ref<HTMLElement>(),scale=ref(1),x=ref(0),y=ref(0),fitting=ref(true),ready=ref(false),renderWidth=ref(900),draft=ref<HighlightRect|null>(null);
const pageWidth=900,ratio=computed(()=>props.session.ratios[props.page]||1),pageHeight=computed(()=>pageWidth/ratio.value);
const sheetStyle=computed(()=>({width:pageWidth+'px',height:pageHeight.value+'px',transform:`translate(calc(-50% + ${x.value}px), calc(-50% + ${y.value}px)) scale(${scale.value})`}));
const lastPoint=ref({x:0,y:0});
const underlining=computed(()=>props.mark.kind==='underline');
const rich=(m:EditorMark)=>m.kind!=='highlight'&&m.kind!=='underline';
const dragMark=computed<EditorMark>(()=>{const g=interaction.value,m=props.mark;return m.kind==='arrow'&&g?.kind==='draw'?{...m,flipX:lastPoint.value.x<g.start.x,flipY:lastPoint.value.y<g.start.y}:m;});
const moved=shallowRef<{id:string;rect:HighlightRect}>();
const shownShots=computed(()=>props.shots.map(s=>moved.value?.id===s.id?{...s,rect:moved.value.rect}:s));
const hovering=ref(false);
const art=ref<HTMLElement>(),glyphRect=shallowRef<HighlightRect>();
const selectedShot=computed(()=>shownShots.value.find(s=>s.id===props.selectedId));
const selectedRect=computed(()=>selectedShot.value?.mark?.kind==='text'&&glyphRect.value?glyphRect.value:selectedShot.value?.rect);
function glyphBounds(id:string){
 const index=shownShots.value.filter(s=>s.mark?.kind==='text').findIndex(s=>s.id===id);
 const node=index>=0?art.value?.querySelectorAll<SVGTextElement>('text:not([text-anchor])')[index]:null;
 const r=node?.getBoundingClientRect();return r?.width&&r.height?r:undefined;
}
const svgScope=useId(),canvasBox=ref({width:0,height:0});
const spotCanvas=computed(()=>{const box=canvasBox.value,w=pageWidth*scale.value,h=pageHeight.value*scale.value;
 const lights:Spot[]=shownShots.value.flatMap(s=>s.mark?.kind==='spotlight'?[{rect:s.rect,mark:s.mark,progress:1}]:[]);
 if(draft.value&&dragMark.value.kind==='spotlight')lights.push({rect:draft.value,mark:dragMark.value,progress:1});
 return canvasSpotSvg(box.width,box.height,{x:(box.width-w)/2+x.value,y:(box.height-h)/2+y.value,width:w,height:h,rotation:0},lights,1,svgScope);
});
const extraOverlay=computed(()=>{const layers=shownShots.value.flatMap(s=>s.mark&&s.mark.kind!=='spotlight'&&rich(s.mark)?[{rect:s.rect,mark:s.mark}]:[]);if(draft.value&&dragMark.value.kind!=='spotlight'&&rich(dragMark.value))layers.push({rect:draft.value,mark:dragMark.value});return layers.length?markSvgMarkup(layers,ratio.value,svgScope):undefined;});
const savedMarks=computed(()=>shownShots.value.map(shot=>{
  const mark=resolveEditorMark(shot,props.legacyOpacity);
  return {shot,kind:mark.kind,style:markStyle(shot.rect,mark)};
}));
type Gesture={pointer:number;session:LiteratureSession;page:number;kind:'pan';button:number;x:number;y:number}|{pointer:number;session:LiteratureSession;page:number;kind:'draw';start:{x:number;y:number}}|{pointer:number;session:LiteratureSession;page:number;kind:'move';id:string;start:{x:number;y:number};rect:HighlightRect};
const interaction=shallowRef<Gesture>();let observer:ResizeObserver|undefined,qualityTimer:ReturnType<typeof setTimeout>|undefined;

function cancel(){
  const previous=interaction.value;interaction.value=undefined;draft.value=null;moved.value=undefined;
  if(previous&&viewport.value?.hasPointerCapture?.(previous.pointer))viewport.value.releasePointerCapture(previous.pointer);
}
function current(event:PointerEvent){const gesture=interaction.value;return gesture?.pointer===event.pointerId&&gesture.session===props.session&&gesture.page===props.page;}
function cancelPointer(event:PointerEvent){if(current(event))cancel();}
function bounds(){const box=viewport.value?.getBoundingClientRect();if(!box?.width||!box.height)return null;if(canvasBox.value.width!==box.width||canvasBox.value.height!==box.height)canvasBox.value={width:box.width,height:box.height};return box;}
function clamp(){const box=bounds();if(!box)return;x.value=clampPan(x.value,pageWidth*scale.value,box.width);y.value=clampPan(y.value,pageHeight.value*scale.value,box.height);}
function quality(immediate=false){
  clearTimeout(qualityTimer);
  const update=()=>{renderWidth.value=pageRenderWidth(pageWidth*scale.value,ratio.value,window.devicePixelRatio||1);};
  if(immediate)update();else qualityTimer=setTimeout(update,80);
}
function fit(){
  const box=bounds();if(!box)return;cancel();scale.value=fitScale(box.width,box.height,pageWidth,pageHeight.value);x.value=y.value=0;fitting.value=true;quality(true);
}
function zoom(next:number,cursorX=0,cursorY=0){
  const box=bounds();if(!box||!ready.value||interaction.value||!Number.isFinite(next))return;
  const fit=fitScale(box.width,box.height,pageWidth,pageHeight.value);next=Math.max(fit/4,Math.min(fit*8,next));
  x.value=zoomOffset(x.value,cursorX,scale.value,next);y.value=zoomOffset(y.value,cursorY,scale.value,next);scale.value=next;fitting.value=false;clamp();quality();
}
function wheel(event:WheelEvent){
  event.preventDefault();const box=bounds();if(!box||interaction.value)return;
  const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?box.height:1);
  zoom(scale.value*Math.exp(-Math.max(-1000,Math.min(1000,delta))*.0015),event.clientX-box.left-box.width/2,event.clientY-box.top-box.height/2);
}
function point(event:PointerEvent){const box=hit.value?.getBoundingClientRect();return box?pagePoint(event.clientX,event.clientY,box):null;}
function hitShot(p:{x:number;y:number}){
 const size=hit.value!.getBoundingClientRect(),px=p.x*size.width,py=p.y*size.height,tol=6;
 const marks=[...props.shots].reverse();let interior:EditorShot|undefined;
 const direct=marks.find(s=>{
  const m=resolveEditorMark(s,props.legacyOpacity),r=editorMarkRect(s.rect,m),x=r.x*size.width,y=r.y*size.height,w=r.width*size.width,h=r.height*size.height;
  if(m.kind==='arrow'){
   const x1=x+(m.flipX?w:0),y1=y+(m.flipY?h:0),dx=(m.flipX?-w:w),dy=(m.flipY?-h:h);
   const t=Math.max(0,Math.min(1,((px-x1)*dx+(py-y1)*dy)/(dx*dx+dy*dy||1)));
   return Math.hypot(px-x1-dx*t,py-y1-dy*t)<tol+m.thickness*size.height/2000;
  }
  if(m.kind==='text'){
   const b=glyphBounds(s.id),pad=tol+(m.strokeWidth??0)*size.height/2000;
   if(b)return px+size.left>=b.left-pad&&px+size.left<=b.right+pad&&py+size.top>=b.top-pad&&py+size.top<=b.bottom+pad;
  }
  const fw=m.kind==='text'?w*(m.fontScale??1):w,fh=m.kind==='text'?h*(m.fontScale??1):h;
  if(px<x-tol||py<y-tol||px>x+fw+tol||py>y+fh+tol)return false;
  if(m.kind==='box'||m.kind==='spotlight'){
   if(Math.min(Math.abs(px-x),Math.abs(px-x-w),Math.abs(py-y),Math.abs(py-y-h))<=tol)return true;
   interior??=s;return false;
  }
  return true;
 });return direct??interior;
}
function down(event:PointerEvent){
  if(interaction.value||!ready.value||![0,1].includes(event.button))return;
  const startPoint=event.button===0&&hit.value?.contains(event.target as Node)?point(event):null;
  const shot=startPoint&&!event.shiftKey?hitShot(startPoint):undefined;
  if(shot&&startPoint){interaction.value={kind:'move',pointer:event.pointerId,session:props.session,page:props.page,id:shot.id,start:startPoint,rect:shot.rect};emit('select',shot.id);}
  else if(event.button===0&&props.armed){
    if(!hit.value?.contains(event.target as Node))return;const start=point(event);if(!start)return;
    lastPoint.value=start;interaction.value={pointer:event.pointerId,session:props.session,page:props.page,kind:'draw',start};draft.value={...start,width:0,height:0};
  }else interaction.value={pointer:event.pointerId,session:props.session,page:props.page,kind:'pan',button:event.button,x:event.clientX,y:event.clientY};
  event.preventDefault();viewport.value?.focus();viewport.value?.setPointerCapture?.(event.pointerId);
}
function move(event:PointerEvent){
  const gesture=interaction.value;if(!gesture){const inside=hit.value?.contains(event.target as Node),p=inside&&!event.shiftKey?point(event):null;hovering.value=!!(p&&hitShot(p));return;}if(!current(event))return;
  if(gesture.kind==='pan'){
    x.value+=event.clientX-gesture.x;y.value+=event.clientY-gesture.y;gesture.x=event.clientX;gesture.y=event.clientY;fitting.value=false;clamp();
  }else if(gesture.kind==='move'){
   const p=point(event);if(!p)return;const r=gesture.rect;
   moved.value={id:gesture.id,rect:{...r,x:Math.max(0,Math.min(1-r.width,r.x+p.x-gesture.start.x)),y:Math.max(0,Math.min(1-r.height,r.y+p.y-gesture.start.y))}};
  }else{
    const p=point(event);if(!p)return;lastPoint.value=p;const start=gesture.start;
    draft.value=underlining.value?underlineFocusRect(start,p.x):{x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),width:Math.abs(start.x-p.x),height:Math.abs(start.y-p.y)};
  }
}
function up(event:PointerEvent){
  const gesture=interaction.value;if(!current(event)||!gesture||event.button!==(gesture.kind==='pan'?gesture.button:0))return;
  move(event);let rect=gesture.kind==='draw'?draft.value:null;const mark=dragMark.value;
  if(rect&&gesture.kind==='draw'){
   const click=rect.width<.008&&rect.height<.008;
   if(click&&(mark.kind==='text'||mark.kind==='number')){
    const h=mark.kind==='number'?.058:.055,w=Math.min(.95,mark.kind==='number'?h/ratio.value:Math.max(.18,Array.from(mark.text).length*.045/ratio.value));
    rect={x:Math.max(0,Math.min(1-w,gesture.start.x-(mark.kind==='number'?w/2:0))),y:Math.max(0,Math.min(1-h,gesture.start.y-h/2)),width:w,height:h};
   }else if(mark.kind==='arrow'&&!click){const width=Math.max(rect.width,.00001),height=Math.max(rect.height,.00001);rect={x:Math.min(rect.x,1-width),y:Math.min(rect.y,1-height),width,height};}
  }
  const finalMove=moved.value;cancel();
  if(gesture.kind==='move'&&finalMove&&(Math.abs(finalMove.rect.x-gesture.rect.x)>1e-6||Math.abs(finalMove.rect.y-gesture.rect.y)>1e-6))emit('move',gesture.id,finalMove.rect);
  if(rect&&(mark.kind==='arrow'?Math.max(rect.width,rect.height)>.005:rect.width>.005&&rect.height>(underlining.value?0:.005)))emit('add',rect,mark);
}
function key(event:KeyboardEvent){
  if(event.key==='Escape'){event.preventDefault();cancel();emit('close');return;}
  if(event.target!==viewport.value)return;
  if(event.key==='+'||event.key==='='){event.preventDefault();zoom(scale.value*1.1);}
  else if(event.key==='-'){event.preventDefault();zoom(scale.value/1.1);}
  else if(event.key==='Home'){event.preventDefault();fit();}
  else if(event.key.startsWith('Arrow')&&!interaction.value){event.preventDefault();x.value+=event.key==='ArrowLeft'?20:event.key==='ArrowRight'?-20:0;y.value+=event.key==='ArrowUp'?20:event.key==='ArrowDown'?-20:0;fitting.value=false;clamp();}
  else if(event.code==='Space'){event.preventDefault();emit('play');}
}
function rectStyle(rect:HighlightRect){return {left:rect.x*100+'%',top:rect.y*100+'%',width:rect.width*100+'%',height:rect.height*100+'%'};}
function markStyle(rect:HighlightRect,mark:EditorMark):CSSProperties{
  return {...rectStyle(editorMarkRect(rect,mark)),backgroundColor:mark.color,opacity:mark.opacity/100,mixBlendMode:mark.kind==='highlight'?'multiply':'normal'};
}
watch([selectedShot,extraOverlay],()=>{const s=selectedShot.value,b=s?.mark?.kind==='text'?glyphBounds(s.id):undefined,box=hit.value?.getBoundingClientRect();
 if(!box||!b||s?.mark?.kind!=='text'){glyphRect.value=undefined;return;}const pad=(s.mark.strokeWidth??0)*box.height/2000;
 glyphRect.value={x:(b.left-box.left-pad)/box.width,y:(b.top-box.top-pad)/box.height,width:(b.width+2*pad)/box.width,height:(b.height+2*pad)/box.height};
},{flush:'post'});
watch(()=>[props.session,props.page],()=>{cancel();ready.value=false;fitting.value=true;void nextTick(fit);});
watch(()=>props.mark.kind,()=>{if(interaction.value?.kind==='draw')cancel();},{flush:'sync'});
onMounted(()=>{window.addEventListener('blur',cancel);if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>{if(fitting.value)fit();else{cancel();clamp();quality();}});if(viewport.value)observer.observe(viewport.value);}fit();viewport.value?.focus();});
onBeforeUnmount(()=>{clearTimeout(qualityTimer);observer?.disconnect();window.removeEventListener('blur',cancel);cancel();});
</script>

<template>
  <section
    class="inspect-overlay"
    role="dialog"
    :aria-label="ui(underlining?'原页划线':'完整页面框选')"
    @keydown.stop="key"
  >
    <div
      ref="viewport"
      class="inspect-viewport"
      :class="{'inspect-viewport--panning':interaction?.kind==='pan'}"
      tabindex="0"
      :aria-label="ui(underlining?'滚轮缩放原页，中键拖动平移，左键拖动划线，Home完整适配，Escape返回编排':'滚轮缩放原页，中键拖动平移，左键框选，Home完整适配，Escape返回编排')"
      @wheel="wheel"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="cancelPointer"
      @lostpointercapture="cancelPointer"
      @auxclick.prevent
    >
      <div
        class="inspect-sheet"
        :style="sheetStyle"
      >
        <PageCanvas
          :session="session"
          :page="page"
          :width="renderWidth"
          :style="{height:'100%',minHeight:'0'}"
          @ready="ready=$event"
        />
        <div
          ref="hit"
          class="inspect-hit"
          :class="{'inspect-hit--line':armed&&underlining,'inspect-hit--over-mark':hovering||interaction?.kind==='move','inspect-hit--browse':!armed,'inspect-hit--text':armed&&mark.kind==='text'}" 
        >
          <span v-if="selectedRect" class="mark-selection-outline" aria-hidden="true" :style="{...rectStyle(selectedRect),borderWidth:(1/scale)+'px'}" />
          <div v-if="extraOverlay" ref="art" class="inspect-overlay-art" v-html="extraOverlay" aria-hidden="true" />
          <template
            v-for="({shot,kind,style},index) in savedMarks"
            :key="shot.id"
          >
            <span
              v-if="kind==='highlight'||kind==='underline'"
              class="inspect-mark"
              :data-mark-kind="kind"
              :style="style"
              aria-hidden="true"
            />
            <span
              v-if="kind==='highlight'||kind==='underline'"
              class="inspect-mark-index"
              :style="{left:shot.rect.x*100+'%',top:shot.rect.y*100+'%'}"
              aria-hidden="true"
            >{{ index+1 }}</span>
          </template>
          <template v-if="draft&&draft.width&&draft.height">
            <span
              v-if="!rich(mark)" class="inspect-mark inspect-mark--draft"
              :data-mark-kind="mark.kind"
              :style="markStyle(draft,mark)"
              aria-hidden="true"
            />
            <span
              v-if="!rich(mark)&&!underlining"
              class="inspect-draft"
              :style="{...rectStyle(draft),'--inspect-outline-width':1.5/scale+'px'}"
              aria-hidden="true"
            />
          </template>
        </div>
      </div>
      <div v-if="spotCanvas" class="inspect-overlay-art canvas-spotlight" v-html="spotCanvas" aria-hidden="true" />
    </div>
    <small class="inspect-help">{{ ui(!armed?'滚轮缩放 · 拖动平移 · 点击工具开始标注':'拖动标注移动 · Shift 强制绘制 · 滚轮缩放 · 中键平移') }}</small>
  </section>
</template>

<style scoped>
.mark-selection-outline{position:absolute;z-index:2;border:1px dashed var(--paper-accent);box-sizing:border-box;pointer-events:none;}

.inspect-overlay-art{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.inspect-hit.inspect-hit--browse{cursor:grab}.inspect-hit.inspect-hit--text{cursor:text}

.inspect-overlay{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--mk-color-bg-panel);z-index:4}
.inspect-viewport{position:relative;flex:1;min-height:0;overflow:hidden;margin:8px 12px;touch-action:none;user-select:none;background:var(--mk-color-bg-workspace)}
.inspect-viewport:focus-visible{outline:var(--mk-border-width-default) solid var(--mk-color-border-focus);outline-offset:calc(-1 * var(--mk-border-width-default))}
.inspect-sheet{position:absolute;isolation:isolate;top:50%;left:50%;transform-origin:center}
.inspect-sheet :deep(.page-canvas canvas){position:absolute;inset:0;width:100%;height:100%;max-height:none;object-fit:fill}
.inspect-hit{position:absolute;inset:0;touch-action:none;cursor:crosshair}
.inspect-hit--line{cursor:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M3 17h18' fill='none' stroke='white' stroke-width='4' stroke-linecap='round'/%3E%3Cpath d='M3 17h18' fill='none' stroke='%231b2420' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E") 3 17,ew-resize}
.inspect-hit.inspect-hit--over-mark{cursor:move}.inspect-viewport--panning,.inspect-viewport--panning .inspect-hit{cursor:grabbing}
.inspect-mark,.inspect-mark-index,.inspect-draft{position:absolute;pointer-events:none}
.inspect-mark-index{z-index:1;min-width:16px;padding:0 2px;border-radius:var(--mk-radius-sm);color:var(--mk-color-text-primary);background:var(--mk-color-bg-panel);text-align:center;font-size:var(--mk-font-size-xs)}
.inspect-draft{z-index:2;outline:var(--inspect-outline-width) solid var(--mk-color-border-focus);outline-offset:calc(-1 * var(--inspect-outline-width));box-shadow:0 0 0 var(--inspect-outline-width) color-mix(in srgb,var(--mk-color-text-primary) 70%,transparent)}
.inspect-help{flex:none;padding:0 12px 6px;color:var(--mk-color-text-secondary);font-size:var(--mk-font-size-xs)}
</style>
