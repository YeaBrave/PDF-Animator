<!-- 文献完整页/缩略图：单飞重绘，保留同页旧像素，换页取消并拒收迟到结果。 -->
<script setup lang="ts">
import {message, ui} from './workstation-language';
import {ref,watch,onBeforeUnmount} from 'vue';
import type {LiteratureSession} from './source';
const props=defineProps<{session:LiteratureSession;page:number;width:number}>();
const emit=defineEmits<{ready:[value:boolean]}>();
const canvas=ref<HTMLCanvasElement>(),error=ref(''),loading=ref(true),hasImage=ref(false);
type Request={session:LiteratureSession;page:number;width:number;token:number};
let token=0,alive=true,running=false,pending:Request|undefined,controller:AbortController|undefined,ownerSession:LiteratureSession|undefined,ownerPage:number|undefined;
async function render(){
 if(running||!pending||!alive)return;
 const request=pending;pending=undefined;running=true;controller=new AbortController();const offscreen=document.createElement('canvas');
 try{
  await request.session.drawPage(request.page,offscreen,request.width,controller.signal);
  if(!alive||request.token!==token||!canvas.value)return;
  const context=canvas.value.getContext('2d');if(!context)throw Error('页面画布初始化失败，请关闭框选后重试。');
  canvas.value.width=offscreen.width;canvas.value.height=offscreen.height;context.drawImage(offscreen,0,0);hasImage.value=true;emit('ready',true);
 }catch(e){if(alive&&request.token===token){error.value=e instanceof Error?e.message:'页面读取失败，请关闭框选后重试。';if(!hasImage.value)emit('ready',false);}}
 finally{offscreen.width=offscreen.height=0;running=false;controller=undefined;if(alive){if(pending)void render();else loading.value=false;}}
}
watch(()=>[props.session,props.page,props.width,canvas.value],()=>{
 if(!canvas.value)return;
 const ownerChanged=props.session!==ownerSession||props.page!==ownerPage;
 if(ownerChanged){ownerSession=props.session;ownerPage=props.page;controller?.abort();hasImage.value=false;canvas.value.width=canvas.value.height=0;emit('ready',false);}
 loading.value=true;error.value='';pending={session:props.session,page:props.page,width:props.width,token:++token};void render();
},{immediate:true,flush:'post'});
onBeforeUnmount(()=>{alive=false;token++;pending=undefined;controller?.abort();if(canvas.value)canvas.value.width=canvas.value.height=0;});
</script>
<template>
  <div
    class="page-canvas"
    :aria-busy="loading"
  >
    <canvas
      ref="canvas"
      :aria-label="ui('文献第'+page+'页')"
      :style="{visibility:hasImage?'visible':'hidden'}"
    />
    <span
      v-if="error"
      role="alert"
    >{{ message(error) }}</span>
    <span
      v-else-if="loading&&!hasImage"
      role="status"
    >{{ ui("正在读取第"+page+"页…") }}</span>
  </div>
</template>
<style scoped>.page-canvas{position:relative;min-height:60px;display:grid;place-items:center;line-height:0}.page-canvas canvas{display:block;width:100%;max-height:100%;object-fit:contain}.page-canvas span{position:absolute;inset:0;display:grid;place-items:center;font-size:var(--mk-font-size-xs);line-height:var(--mk-line-height-normal);color:var(--mk-color-text-secondary);background:var(--mk-color-bg-control);padding:var(--mk-space-2)}</style>
