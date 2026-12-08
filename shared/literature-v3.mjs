import {getPreset} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/catalog.ts';
import {getPresetTiming} from '../web/features/literature-animation/core/src/templates/LiteraturePresets/focus-scenarios.ts';
import {getEntranceEnd} from './literature.mjs';

const choices=(value,allowed,label)=>{if(!allowed.includes(value))throw Error(`${label}无效`);return value;};
const number=(value,min,max,label)=>{if(!Number.isInteger(value)||value<min||value>max)throw Error(`${label}无效`);return value;};
const keys=(value,allowed)=>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('项目格式无效');for(const key of Object.keys(value))if(!allowed.includes(key))throw Error(`未知字段：${key}`);};
const end=shot=>shot.start+shot.liftDuration+shot.holdDuration;
const rectValue=rect=>{keys(rect,['x','y','width','height']);if(!['x','y','width','height'].every(k=>typeof rect[k]==='number'&&Number.isFinite(rect[k]))||rect.x<0||rect.y<0||rect.width<=0||rect.height<=0||rect.x+rect.width>1.000001||rect.y+rect.height>1.000001)throw Error('高亮区域须在页面内');return {x:rect.x,y:rect.y,width:rect.width,height:rect.height};};

export function normalizeEditorProject(input,{pageCount,assetIds,sourceKind}={}){
 keys(input,['version','name','assetId','sourceKind','pages','presetId','background','opacity','shots']);
 if(input.version!==3)throw Error('文献项目版本无效');number(pageCount,1,Number.MAX_SAFE_INTEGER,'源页数');
 const kind=choices(input.sourceKind,['pdf','image','image-set'],'素材类型');if(sourceKind&&kind!==sourceKind)throw Error('素材类型与文件不匹配');
 if(typeof input.assetId!=='string'||!/^[-\w]{1,100}$/.test(input.assetId)||(assetIds&&!new Set(assetIds).has(input.assetId)))throw Error('素材不存在');
 if(!Array.isArray(input.pages)||!input.pages.length)throw Error('请至少选择一页');
 const pages=input.pages.map(n=>number(n,1,kind==='image'?1:pageCount,'页码'));if(new Set(pages).size!==pages.length)throw Error('页码重复');
 if(!Array.isArray(input.shots))throw Error('聚焦镜头无效');
 const ids=new Set();let previous=getEntranceEnd(pages.length),previousPage=-1;
 const shots=input.shots.map(shot=>{
  keys(shot,['id','page','start','liftDuration','holdDuration','rect']);
  if(typeof shot.id!=='string'||!/^[-\w]{1,100}$/.test(shot.id)||ids.has(shot.id))throw Error('聚焦镜头标识无效');ids.add(shot.id);
  const page=number(shot.page,1,pageCount,'镜头页码'),order=pages.indexOf(page);if(order<0||order<previousPage)throw Error('聚焦镜头须遵循入摞页序');previousPage=order;
  const start=number(shot.start,getEntranceEnd(pages.length),Number.MAX_SAFE_INTEGER,'触发帧');
  const liftDuration=number(shot.liftDuration,24,150,'抽页帧数'),holdDuration=number(shot.holdDuration,0,180,'停留帧数');
  if(start<previous)throw Error('聚焦镜头不能重叠');previous=start+liftDuration+holdDuration;
  return {id:shot.id,page,start,liftDuration,holdDuration,rect:rectValue(shot.rect)};
 });
 const presetId=getPreset(input.presetId).id;
 return {version:3,name:typeof input.name==='string'?input.name.trim().slice(0,120)||'文献动效':'文献动效',assetId:input.assetId,sourceKind:kind,pages,presetId,background:choices(input.background,['dark','light','transparent'],'背景'),opacity:choices(input.opacity,['weak','medium','strong'],'高亮强度'),shots};
}

export function createEditorProject(pageCount,assetId,sourceKind='pdf',name='文献动效'){
 const pages=Array.from({length:Math.min(pageCount,5)},(_,i)=>i+1);
 return normalizeEditorProject({version:3,name,assetId,sourceKind,pages,presetId:'00002370',background:'dark',opacity:'medium',shots:[]},{pageCount});
}

export function migrateEditorProject(old,{pageCount,assetIds,sourceKind}={}){
 const shots=old.cues.filter(c=>c.rect).map(c=>({id:c.id,page:c.page,start:c.start,liftDuration:c.liftDuration,holdDuration:c.holdDuration,rect:c.rect}));
 let next=getEntranceEnd(old.pages.length);for(const shot of shots){shot.start=Math.max(next,shot.start);next=end(shot);}
 return normalizeEditorProject({version:3,name:old.name,assetId:old.assetId,sourceKind:old.sourceKind,pages:old.pages,presetId:old.presetId||'00002370',background:old.background,opacity:old.opacity,shots},{pageCount,assetIds,sourceKind});
}

export function scheduleEditorShots(project,shots){
 const order=new Map(project.pages.map((p,i)=>[p,i]));let next=getEntranceEnd(project.pages.length);
 return {...project,shots:shots.filter(s=>order.has(s.page)).sort((a,b)=>order.get(a.page)-order.get(b.page)).map(s=>{const shot={...s,start:Math.max(next,s.start)};next=end(shot);return shot;})};
}
export function reconcileEditorPages(project,pages){return scheduleEditorShots({...project,pages:[...new Set(pages)]},project.shots);}
export function addEditorShot(project,page,rect,id,afterId){
 const shot={id,page,start:getEntranceEnd(project.pages.length),liftDuration:45,holdDuration:45,rect};
 const index=afterId?project.shots.findIndex(s=>s.id===afterId):-1;
 const shots=[...project.shots];shots.splice(index<0?shots.length:index+1,0,shot);
 return scheduleEditorShots(project,shots);
}
export function updateEditorShot(project,id,patch){return scheduleEditorShots(project,project.shots.map(s=>s.id===id?{...s,...patch}:s));}
export function removeEditorShot(project,id){return scheduleEditorShots(project,project.shots.filter(s=>s.id!==id));}
export function buildEditorFocusCues(project){
 const intro=getPresetTiming(getPreset(project.presetId),{pages:project.pages}).introEnd,entrance=getEntranceEnd(project.pages.length);
 return project.shots.map(s=>({page:s.page,rect:s.rect,start:intro+(s.start-entrance)/30,move:s.liftDuration/30,hold:s.holdDuration/30,highlight:true}));
}
export const getEditorDuration=project=>getPresetTiming(getPreset(project.presetId),{pages:project.pages,focusCues:buildEditorFocusCues(project)}).outputFrames;
export const getEditorFps=()=>60;
export function buildEditorProps(project,{sourceUrl='',width,height,pageSources,aspectRatios}={}){
 return {src:sourceUrl,sourceKind:project.sourceKind,sourceWidth:width,sourceHeight:height,pageSources,aspectRatios,pages:project.pages,presetId:project.presetId,background:project.background,opacity:project.opacity,focusCues:buildEditorFocusCues(project)};
}
