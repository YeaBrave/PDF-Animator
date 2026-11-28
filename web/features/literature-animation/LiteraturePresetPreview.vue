<script setup lang="ts">
import {onBeforeUnmount,onMounted,ref} from 'vue';
import {getPreset} from './core/src/templates/LiteraturePresets/catalog';
import {getPresetTiming} from './core/src/templates/LiteraturePresets/focus-scenarios';
import {mountLiteraturePreview} from './preview';
import {presetPaper,presetPaperRatios} from './preset-demo';

const props=defineProps<{presetId:string;label:string;left:number;top:number;width:number}>();
const host=ref<HTMLElement>();
let preview:ReturnType<typeof mountLiteraturePreview>|undefined;

onMounted(()=>{
 if(!host.value)return;
 const preset=getPreset(props.presetId),pages=Array.from({length:preset.defaultPages},(_,i)=>i+1);
 const base={presetId:preset.id,pages,sourceKind:'image-set' as const,background:'dark' as const,
  pageSources:Object.fromEntries(pages.map(page=>[page,presetPaper(page)])),aspectRatios:presetPaperRatios(pages)};
 const intro=getPresetTiming(preset,{...base,focusCues:[]}).introEnd;
 const input={...base,focusCues:[{page:pages[0],rect:{x:.16,y:.27,width:.66,height:.09},start:intro+.12,move:1.2,hold:.65,highlight:true}]};
 const duration=getPresetTiming(preset,input).outputFrames;
 preview=mountLiteraturePreview(host.value,{frame:()=>{},playing:()=>{}},true);
 preview.update(input,duration,preset.id);
 preview.seek(Math.round(Math.min(.6,intro*.22)*60));
 preview.play();
});
onBeforeUnmount(()=>preview?.dispose());
</script>

<template>
  <Teleport to="body">
    <aside class="preset-demo" :style="{left:left+'px',top:top+'px',width:width+'px'}" aria-hidden="true">
      <div ref="host" class="preset-demo-view" />
      <strong>{{ label }}</strong>
    </aside>
  </Teleport>
</template>

<style scoped>
.preset-demo{position:fixed;z-index:2000;display:grid;gap:6px;padding:5px 5px 7px;box-sizing:border-box;pointer-events:none;border:1px solid #666166;border-radius:9px;background:#252326;color:#f4eeef;box-shadow:0 5px 24px #0007;font:600 13px/1.2 system-ui,sans-serif}
.preset-demo-view{aspect-ratio:16/9;background:#1a1c20;border-radius:5px;overflow:hidden}
.preset-demo-view :deep([data-preset-phase]){will-change:transform}
.preset-demo strong{overflow:hidden;padding-inline:4px;text-overflow:ellipsis;white-space:nowrap}
</style>
