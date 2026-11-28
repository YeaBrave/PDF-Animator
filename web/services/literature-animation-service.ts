// 文献草稿/工程串行写入统一存储；队列前捕获快照，读取/保存失败不覆盖已存项目。
import {readUserData,saveUserData} from './storage-service';
import type {EditorProject} from '@/features/literature-animation/core/shared/literature-v3.mjs';
export type LiteratureSource={id:string;kind:'pdf'|'image'|'image-set'|'mixed';pageCount:number;files:Array<{name:string;path:string;width:number;height:number}>};
export type LiteratureDocument={id:string;project:EditorProject;source:LiteratureSource;updatedAt:number};
type State={version:1;draft:LiteratureDocument|null;projects:LiteratureDocument[]};
export function createLiteratureStore(){
 const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
 let state:State={version:1,draft:null,projects:[]},ready=false,queue=Promise.resolve();let initialization:Promise<void>|undefined;
 async function load(){if(ready)return;initialization??=(async()=>{const value=await readUserData('literatureAnimationState');if(value)state=value as State;ready=true;})().catch(e=>{initialization=undefined;throw e;});await initialization;}
 async function read<T>(fn:()=>T){await queue.catch(()=>{});await load();return clone(fn());}
 function write<T>(fn:(next:State)=>T){const operation=queue.catch(()=>{}).then(async()=>{await load();const next=clone(state),result=fn(next);await saveUserData('literatureAnimationState',next);state=next;return clone(result);});queue=operation.then(()=>{});return operation;}
 return {
  draft:()=>read(()=>state.draft),list:()=>read(()=>state.projects),get:(id:string)=>read(()=>state.projects.find(p=>p.id===id)??null),
  saveDraft:(data:LiteratureDocument)=>{const captured=clone(data);return write(next=>{next.draft=captured;return captured;});},
  save:(data:LiteratureDocument)=>{const captured=clone(data);return write(next=>{const index=next.projects.findIndex(p=>p.id===captured.id);if(index<0){if(next.projects.length>=100)throw Error('工程已达100项，请整理后保存。');next.projects.unshift(captured);}else next.projects[index]=captured;return captured;});},
  rename:(id:string,name:string)=>write(next=>{const p=next.projects.find(p=>p.id===id);if(!p)throw Error('工程不存在');const text=name.trim();if(!text||Array.from(text).length>120)throw Error('名称须为1至120字');p.project.name=text;p.updatedAt=Date.now();return p;}),
  duplicate:(id:string)=>write(next=>{const original=next.projects.find(p=>p.id===id);if(!original)throw Error('工程不存在');if(next.projects.length>=100)throw Error('工程已达100项');const p={...clone(original),id:crypto.randomUUID(),updatedAt:Date.now()};p.project.name=Array.from(p.project.name).slice(0,110).join('')+' 副本';next.projects.unshift(p);return p;}),
  remove:(id:string)=>write(next=>{next.projects=next.projects.filter(p=>p.id!==id);return null;}),flush:()=>queue,
 };
}
