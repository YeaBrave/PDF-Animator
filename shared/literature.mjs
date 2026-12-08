import {getPreset} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/catalog.ts';
import {getPresetTiming} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/focus-scenarios.ts';

export const LOCKED_TIMING = Object.freeze({entryFrames:24,settleFrames:6,layerFrames:24,layerGap:3,returnFrames:18,tailFrames:12});
export const OPACITY = Object.freeze({weak:.22,medium:.38,strong:.55});
export const getEntranceEnd = count => LOCKED_TIMING.entryFrames + LOCKED_TIMING.settleFrames + LOCKED_TIMING.layerFrames + Math.max(0,count-1)*LOCKED_TIMING.layerGap;
export const getCueEnd = cue => cue.start + cue.liftDuration + cue.holdDuration + LOCKED_TIMING.returnFrames;
export const PRESET_DEFAULT_RECT = Object.freeze({x:.12,y:.38,width:.56,height:.07});
export const getLiteratureFps = project => project.presetId?60:30;
export function buildPresetFocusCues(project){
 if(!project.presetId)return undefined;
 const intro=getPresetTiming(getPreset(project.presetId),{pages:project.pages}).introEnd;
 const entrance=getEntranceEnd(project.pages.length);
 return project.cues.map(c=>({page:c.page,rect:c.rect??PRESET_DEFAULT_RECT,
  start:intro+(c.start-entrance)/30,move:c.liftDuration/30,hold:c.holdDuration/30,highlight:c.rect!==null}));
}
export const getLiteratureDuration = project => project.presetId
 ? getPresetTiming(getPreset(project.presetId),{pages:project.pages,focusCues:buildPresetFocusCues(project)}).outputFrames
 : Math.max(getEntranceEnd(project.pages.length),...project.cues.map(getCueEnd)) + LOCKED_TIMING.tailFrames;
function integer(value,min,max,label){if(!Number.isInteger(value)||value<min||value>max)throw Error(`${label}须在 ${min}–${max} 之间`);return value;}
function fields(object,allowed){for(const key of Object.keys(object))if(!allowed.includes(key))throw Error(`未知字段：${key}`);}
function choice(value,choices,label){if(!choices.includes(value))throw Error(`${label}无效`);return value;}
export function normalizeLiteratureProject(input,{pageCount,assetIds,sourceKind}={}){
 if(!input||input.version!==2)throw Error('文献项目版本无效');
 fields(input,['version','name','assetId','sourceKind','pages','entrance','background','opacity','cues','presetId']);
 integer(pageCount,1,300,'源文档页数');
 const kind=choice(input.sourceKind,['pdf','image'],'素材类型');
 if(sourceKind&&kind!==sourceKind)throw Error('素材类型与文件不匹配');
 const assetId=input.assetId;
 if(typeof assetId!=='string'||!/^[\w-]{1,100}$/.test(assetId)||(assetIds&&!new Set(assetIds).has(assetId)))throw Error('素材不存在');
 if(!Array.isArray(input.pages)||input.pages.length<1||input.pages.length>30)throw Error('请选择 1–30 页');
 const pages=[...new Set(input.pages.map(n=>integer(n,1,kind==='image'?1:pageCount,'页码')))].sort((a,b)=>a-b);
 if(pages.length!==input.pages.length)throw Error('页码重复');
 if(!Array.isArray(input.cues)||input.cues.length!==pages.length)throw Error('每个选中页需要一个抽页节点');
 const ids=new Set(),cuePages=new Set();
 const cues=input.cues.map(c=>{
  if(!c||typeof c.id!=='string'||!/^[\w-]{1,100}$/.test(c.id)||ids.has(c.id))throw Error('抽页节点标识无效');ids.add(c.id);
  fields(c,['id','page','start','liftDuration','holdDuration','rect']);
  if(!pages.includes(c.page)||cuePages.has(c.page))throw Error('抽页节点页码无效');cuePages.add(c.page);
  let rect=null;
  if(c.rect!=null){const r=c.rect;fields(r,['x','y','width','height']);for(const k of ['x','y','width','height'])if(typeof r[k]!=='number'||!Number.isFinite(r[k]))throw Error('高亮区域无效');
   if(r.x<0||r.y<0||r.width<=0||r.height<=0||r.x+r.width>1.000001||r.y+r.height>1.000001)throw Error('高亮区域须在页面内');
   rect={x:r.x,y:r.y,width:r.width,height:r.height};
  }
  return {id:c.id,page:c.page,start:integer(c.start,getEntranceEnd(pages.length),9000,'触发帧'),liftDuration:integer(c.liftDuration,24,150,'抽页帧数'),holdDuration:integer(c.holdDuration,0,180,'停留帧数'),rect};
 }).sort((a,b)=>a.start-b.start);
 for(let i=1;i<cues.length;i++)if(cues[i].start<getCueEnd(cues[i-1]))throw Error('抽页节点不能重叠');
 const presetId=input.presetId===undefined?undefined:getPreset(input.presetId).id;
 const project={version:2,name:typeof input.name==='string'?input.name.trim().slice(0,120)||'文献动效':'文献动效',assetId,sourceKind:kind,pages,entrance:choice(input.entrance,['up','right','gather'],'入场方向'),background:choice(input.background,['dark','light','transparent'],'背景'),opacity:choice(input.opacity,['weak','medium','strong'],'高亮强度'),cues,...(presetId?{presetId}:{})};
 if(getLiteratureDuration(project)>getLiteratureFps(project)*300)throw Error('视频最长为 5 分钟');
 return project;
}
export function createLiteratureProject(pageCount,assetId,sourceKind='pdf',name='文献动效'){
 const pages=Array.from({length:Math.min(sourceKind==='image'?1:pageCount,5)},(_,i)=>i+1);
 let start=getEntranceEnd(pages.length)+12;
 return normalizeLiteratureProject({version:2,name,assetId,sourceKind,pages,entrance:'up',presetId:'00002370',background:'dark',opacity:'medium',cues:pages.map(page=>{const cue={id:`page-${page}`,page,start,liftDuration:45,holdDuration:45,rect:null};start=getCueEnd(cue)+12;return cue;})},{pageCount});
}
// Preserve user timing and regions; only move following cues when necessary to avoid overlap.
export function reconcileLiteraturePages(project,pages){
 pages=[...new Set(pages)].sort((a,b)=>a-b);let next=getEntranceEnd(pages.length)+12;
 const existing=project.cues.filter(c=>pages.includes(c.page)).sort((a,b)=>a.start-b.start);
 const cues=[...existing,...pages.filter(page=>!existing.some(c=>c.page===page)).map(page=>({id:`page-${page}`,page,start:next,liftDuration:45,holdDuration:45,rect:null}))].map(c=>{const cue={...c,start:Math.max(next,c.start)};next=getCueEnd(cue)+12;return cue;});
 return {...project,pages,cues};
}
export function changeLiteratureCue(project,id,patch){
 let next=getEntranceEnd(project.pages.length);
 return {...project,cues:project.cues.map(c=>c.id===id?{...c,...patch}:c).map(c=>{const cue={...c,start:Math.max(next,c.start)};next=getCueEnd(cue);return cue;})};
}
export function buildLiteratureProps(project,{sourceUrl,width,height}){return {src:sourceUrl,sourceKind:project.sourceKind,sourceWidth:width,sourceHeight:height,pages:project.pages,entrance:project.entrance,background:project.background,opacity:project.opacity,cues:project.cues,...(project.presetId?{presetId:project.presetId,focusCues:buildPresetFocusCues(project)}:{})};}
