<script setup lang="ts">
import {onBeforeUnmount,ref} from 'vue';

const props=withDefaults(defineProps<{
 label:string;
 controls:string;
 orientation:'vertical'|'horizontal';
 value:number;
 min:number;
 max:number;
 defaultValue:number;
 direction?:1|-1;
}>(),{direction:1});
const emit=defineEmits<{resize:[value:number,commit:boolean];dragState:[active:boolean]}>();
const dragging=ref(false);
let drag:{id:number;position:number;value:number;pending:number}|undefined,frame=0;
const coordinate=(event:PointerEvent)=>props.orientation==='vertical'?event.clientX:event.clientY;
function resize(value:number,commit=true){emit('resize',Math.max(props.min,Math.min(props.max,value)),commit);}
function down(event:PointerEvent){
 if(event.button!==0||drag)return;
 const target=event.currentTarget as HTMLElement;
 target.focus({preventScroll:true});
 target.setPointerCapture(event.pointerId);
 drag={id:event.pointerId,position:coordinate(event),value:props.value,pending:props.value};
 dragging.value=true;
 emit('dragState',true);
 event.preventDefault();
}
function move(event:PointerEvent){
 if(drag?.id!==event.pointerId)return;
 drag.pending=drag.value+(coordinate(event)-drag.position)*props.direction;
 if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(drag)resize(drag.pending,false);});
}
function end(event:PointerEvent){
 if(drag?.id!==event.pointerId)return;
 if(frame){cancelAnimationFrame(frame);frame=0;}
 const value=event.type==='pointerup'?drag.value+(coordinate(event)-drag.position)*props.direction:drag.pending;
 drag=undefined;
 resize(value);
 dragging.value=false;
 emit('dragState',false);
}
onBeforeUnmount(()=>{if(frame)cancelAnimationFrame(frame);});
function keydown(event:KeyboardEvent){
 const step=event.shiftKey?32:8;
 const negative=props.orientation==='vertical'?'ArrowLeft':'ArrowUp';
 const positive=props.orientation==='vertical'?'ArrowRight':'ArrowDown';
 const next=event.key==='Home'?props.min:event.key==='End'?props.max
 :event.key===negative?props.value-step*props.direction:event.key===positive?props.value+step*props.direction:undefined;
 if(next===undefined)return;
 event.preventDefault();resize(next);
}
</script>

<template>
  <div
    class="workspace-divider"
    :class="['workspace-divider--'+orientation, {'workspace-divider--dragging':dragging}]"
    role="separator"
    tabindex="0"
    :aria-label="label"
    :title="label"
    :aria-controls="controls"
    :aria-orientation="orientation"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="value"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="end"
    @lostpointercapture="end"
    @keydown="keydown"
    @dblclick="resize(defaultValue)"
  />
</template>
