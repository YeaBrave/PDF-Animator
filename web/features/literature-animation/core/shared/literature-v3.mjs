import {getPreset} from '../src/templates/LiteraturePresets/catalog.ts';
import {getPresetTiming} from '../src/templates/LiteraturePresets/focus-scenarios.ts';
import {getEntranceEnd} from './literature.mjs';
import {resolveLiteratureFrame,resolveLiteratureOutput} from './frame.mjs';
import {legacyEditorMark,normalizeEditorMark} from './literature-marks.ts';

const choices=(value,allowed,label)=>{if(!allowed.includes(value))throw Error(`${label}无效`);return value;};
const number=(value,min,max,label)=>{if(!Number.isInteger(value)||value<min||value>max)throw Error(`${label}无效`);return value;};
const keys=(value,allowed)=>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('项目格式无效');for(const key of Object.keys(value))if(!allowed.includes(key))throw Error(`未知字段：${key}`);};
export const MAX_EDITOR_PAGES=15;
const end=shot=>shot.start+shot.liftDuration+shot.holdDuration;
const rectValue=rect=>{keys(rect,['x','y','width','height']);if(!['x','y','width','height'].every(k=>typeof rect[k]==='number'&&Number.isFinite(rect[k]))||rect.x<0||rect.y<0||rect.width<=0||rect.height<=0||rect.x+rect.width>1.000001||rect.y+rect.height>1.000001)throw Error('高亮区域须在页面内');return {x:rect.x,y:rect.y,width:rect.width,height:rect.height};};

export function normalizeEditorProject(input,{pageCount,assetIds,sourceKind}={}){
 keys(input,['version','name','assetId','sourceKind','pages','presetId','background','opacity','shots','frameAspectRatio','outputQuality','introFrames','outroFrames','removedPages','instantFocus']);
 if(input.instantFocus!==undefined&&typeof input.instantFocus!=='boolean')throw Error('定位方式无效');
 const frame=resolveLiteratureOutput(input),retime={};for(const k of ['introFrames','outroFrames'])if(input[k]!==undefined){const n=number(input[k],0,1800,'转场帧数');if(n)retime[k]=n;}
 if(input.version!==3)throw Error('文献项目版本无效');number(pageCount,1,Number.MAX_SAFE_INTEGER,'源页数');
 const kind=choices(input.sourceKind,['pdf','image','image-set','mixed'],'素材类型');if(sourceKind&&kind!==sourceKind)throw Error('素材类型与文件不匹配');
 if(typeof input.assetId!=='string'||!/^[-\w]{1,100}$/.test(input.assetId)||(assetIds&&!new Set(assetIds).has(input.assetId)))throw Error('素材不存在');
 if(!Array.isArray(input.pages))throw Error('页码列表无效');
 const pages=input.pages.map(n=>number(n,1,kind==='image'?1:pageCount,'页码'));if(new Set(pages).size!==pages.length)throw Error('页码重复');
 if(pages.length>MAX_EDITOR_PAGES)throw Error('单个预设最多编排 15 页');
 const removedPages=input.removedPages===undefined?[]:input.removedPages;
 if(!Array.isArray(removedPages)||new Set(removedPages).size!==removedPages.length)throw Error('移除页码无效');
 for(const page of removedPages){number(page,1,pageCount,'移除页码');if(pages.includes(page))throw Error('已移除页面不能参与编排');}
 if(!Array.isArray(input.shots))throw Error('聚焦镜头无效');
 const ids=new Set();let previous=getEntranceEnd(pages.length);
 const shots=input.shots.map(shot=>{
  keys(shot,['id','page','start','liftDuration','holdDuration','rect','mark']);
  if(typeof shot.id!=='string'||!/^[-\w]{1,100}$/.test(shot.id)||ids.has(shot.id))throw Error('聚焦镜头标识无效');ids.add(shot.id);
  const page=number(shot.page,1,pageCount,'镜头页码');if(!pages.includes(page))throw Error('镜头页码未参与编排');
  number(shot.start,0,Number.MAX_SAFE_INTEGER,'触发帧');const start=previous;
  const liftDuration=number(shot.liftDuration,24,150,'抽页帧数'),holdDuration=number(shot.holdDuration,0,180,'停留帧数');
  previous=start+liftDuration+holdDuration;
  return {id:shot.id,page,start,liftDuration,holdDuration,rect:rectValue(shot.rect),...(shot.mark===undefined?{}:{mark:normalizeEditorMark(shot.mark)})};
 });
 const presetId=getPreset(input.presetId).id;
 return {version:3,...retime,...(removedPages.length?{removedPages:[...removedPages].sort((a,b)=>a-b)}:{}),name:typeof input.name==='string'?input.name.trim().slice(0,120)||'文献动效':'文献动效',assetId:input.assetId,sourceKind:kind,pages,presetId,background:choices(input.background,['dark','light','transparent'],'背景'),opacity:choices(input.opacity,['weak','medium','strong'],'高亮强度'),shots,...(input.frameAspectRatio===undefined?{}:{frameAspectRatio:frame.aspectRatio}),...(input.instantFocus?{instantFocus:true}:{}),...(input.outputQuality===undefined?{}:{outputQuality:frame.quality})};
}

export function createEditorProject(pageCount,assetId,sourceKind='pdf',name='文献动效'){
 const pages=Array.from({length:Math.min(pageCount,5)},(_,i)=>i+1);
 return normalizeEditorProject({version:3,name,assetId,sourceKind,pages,presetId:'00002370',background:'dark',opacity:'medium',shots:[]},{pageCount});
}

export function migrateEditorProject(old,{pageCount,assetIds,sourceKind}={}){
 if(!old||typeof old!=='object')throw Error('文献项目格式无效');
 if(old.version===3)return normalizeEditorProject(clampEditorPages(old),{pageCount,assetIds,sourceKind});
 if(old.version===1)return migrateV1EditorProject(old,{pageCount,assetIds,sourceKind});
 if(old.version!==2||!Array.isArray(old.cues))throw Error('文献项目版本无效');
 const shots=old.cues.filter(c=>c.rect).map(c=>({id:c.id,page:c.page,start:c.start,liftDuration:c.liftDuration,holdDuration:c.holdDuration,rect:c.rect}));
 let next=getEntranceEnd(old.pages.length);for(const shot of shots){shot.start=Math.max(next,shot.start);next=end(shot);}
 return normalizeEditorProject(clampEditorPages({version:3,name:old.name,assetId:old.assetId,sourceKind:old.sourceKind,pages:old.pages,presetId:old.presetId||'00002370',background:old.background,opacity:old.opacity,shots}),{pageCount,assetIds,sourceKind});
}

// Older drafts could hold more pages than a preset arranges; keep the first fifteen and their shots.
function clampEditorPages(project){
 if(!Array.isArray(project.pages)||project.pages.length<=MAX_EDITOR_PAGES)return project;
 const pages=project.pages.slice(0,MAX_EDITOR_PAGES),keep=new Set(pages);
 return {...project,pages,shots:Array.isArray(project.shots)?project.shots.filter(s=>keep.has(s.page)):project.shots};
}

// v1 没有可编辑框选数据；保留页序与 focus/switch 页，给迁入项目一个可继续编辑的默认框。
function migrateV1EditorProject(old,{pageCount,assetIds,sourceKind}={}){
 const pages=Array.isArray(old.pages)?old.pages:[];
 const script=Array.isArray(old.script)?old.script:[];
 const selected=new Set(pages);let next=getEntranceEnd(pages.length),index=0;const shots=[];
 for(const scene of script){
  if(!scene||!['focus','switch'].includes(scene.type)||!selected.has(scene.page))continue;
  const duration=Number.isSafeInteger(scene.duration)?scene.duration:90;
  const liftDuration=Math.max(24,Math.min(150,Math.round(duration/2)));
  const holdDuration=Math.max(0,Math.min(180,duration-liftDuration));
  const shot={id:`legacy-${index++}`,page:scene.page,start:next,liftDuration,holdDuration,rect:{x:.12,y:.38,width:.56,height:.07}};
  shots.push(shot);next=end(shot);
 }
 return normalizeEditorProject({version:3,name:old.name,assetId:old.pdfAssetId,sourceKind:sourceKind||'pdf',pages,presetId:'00002370',background:'dark',opacity:'medium',shots},{pageCount,assetIds,sourceKind});
}

export function scheduleEditorShots(project,shots){
 const selected=new Set(project.pages);let next=getEntranceEnd(project.pages.length);
 return {...project,shots:shots.filter(s=>selected.has(s.page)).map(s=>{const shot={...s,start:next};next=end(shot);return shot;})};
}
export function availableEditorPages(project,pageCount){const removed=new Set(project?.removedPages??[]);return Array.from({length:pageCount},(_,i)=>i+1).filter(p=>!removed.has(p));}
export function removeEditorPages(project,pages){
 const removed=new Set([...(project.removedPages??[]),...pages]);
 return scheduleEditorShots({...project,removedPages:[...removed].sort((a,b)=>a-b),pages:project.pages.filter(p=>!removed.has(p))},project.shots);
}
export function reconcileEditorPages(project,pages){const removed=new Set(project.removedPages??[]);return scheduleEditorShots({...project,pages:[...new Set(pages)].filter(p=>!removed.has(p))},project.shots);}
export function addEditorShot(project,page,rect,id,afterId,mark){
 const shot={id,page,start:getEntranceEnd(project.pages.length),liftDuration:45,holdDuration:45,rect,...(mark===undefined?{}:{mark:normalizeEditorMark(mark)})};
 const index=afterId?project.shots.findIndex(s=>s.id===afterId):-1;
 const shots=[...project.shots];shots.splice(index<0?shots.length:index+1,0,shot);
 return scheduleEditorShots(project,shots);
}
export function updateEditorShot(project,id,patch){return scheduleEditorShots(project,project.shots.map(s=>s.id===id?{...s,...patch}:s));}
export function removeEditorShot(project,id){return scheduleEditorShots(project,project.shots.filter(s=>s.id!==id));}
export function resolveEditorMark(shot,legacyOpacity){return shot.mark??legacyEditorMark(legacyOpacity);}
export function buildEditorFocusCues(project){
 const intro=getPresetTiming(getPreset(project.presetId),{pages:project.pages,introFrames:project.introFrames}).introEnd,entrance=getEntranceEnd(project.pages.length);
 return project.shots.map(s=>({page:s.page,rect:s.rect,start:intro+(s.start-entrance)/30,move:s.liftDuration/30,hold:s.holdDuration/30,highlight:true,...(s.mark===undefined?{}:{mark:s.mark})}));
}
export const getEditorDuration=project=>!project.pages.length?1:getPresetTiming(getPreset(project.presetId),{pages:project.pages,introFrames:project.introFrames,outroFrames:project.outroFrames,focusCues:buildEditorFocusCues(project)}).outputFrames;
export const getEditorFps=()=>60;
export function buildEditorProps(project,{sourceUrl='',width,height,pageSources,pdfPages,aspectRatios}={}){
 return {...(project.introFrames?{introFrames:project.introFrames}:{}),...(project.outroFrames?{outroFrames:project.outroFrames}:{}),src:sourceUrl,sourceKind:project.sourceKind,sourceWidth:width,sourceHeight:height,pageSources,pdfPages,aspectRatios,pages:project.pages,presetId:project.presetId,background:project.background,opacity:project.opacity,focusCues:buildEditorFocusCues(project),cumulativeMarks:true,instantFocus:project.instantFocus===true,...(project.frameAspectRatio===undefined?{}:{frameAspectRatio:resolveLiteratureFrame(project).aspectRatio})};
}
