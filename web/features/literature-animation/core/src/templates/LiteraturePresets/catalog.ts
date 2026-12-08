import {expandedPresetScene} from './expanded-layout.ts';
import {getScene} from '../ReferenceReveal/motion.ts';
import {stackPresets} from './stacks.ts';
import {collagePresets} from './collages.ts';
import type {PresetSpec} from './shared.ts';
const approved: PresetSpec = {
  id:'00002370',name:'纸摞揭页 · 已确认',description:'错相下入，旧封面右退，后页显露并连续聚焦',
  referenceFile:'/reference.mp4',referenceFps:30,referenceFrames:127,durationSeconds:6.6,defaultPages:4,
  entryEnd:40/30,focusStart:49/30,readStart:94/30,exitStart:5,
  sourceNote:'原片4.23秒；延长阅读与右向出场为设计补齐。保持已确认的核心和60fps成片不变。',
  sample:(t,props,aspects)=>getScene(t*30,props,aspects),
};
const sampleFiles:Record<string,string>={'00007092':'/sample-00007092.pdf','00006249':'/sample-00006249.pdf','00006690':'/sample-00006690.pdf'};
export const PRESETS = [approved,...stackPresets,...collagePresets].map(p=>({...p,sample:(t: number, props: Parameters<PresetSpec['sample']>[1], aspects:Record<number,number>)=>expandedPresetScene(p,t,props,aspects)??p.sample(t,props,aspects),sampleFile:sampleFiles[p.id] ?? '/sample.pdf',referenceSeconds:p.referenceFrames/p.referenceFps,outputFrames:Math.round(p.durationSeconds*60)}));
export function getPreset(id = '00002370') {
  const preset = PRESETS.find(p=>p.id===id);
  if (!preset) throw new Error(`未知文献预设：${id}`);
  return preset;
}
