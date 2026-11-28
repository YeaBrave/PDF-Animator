import {json,request} from './literature-web-api';
import {locale,tr,ui} from '../features/literature-animation/workstation-language';
import type {LiteratureDocument} from './literature-animation-service';

export type LiteratureRenderStatus={state:'idle'|'running'|'complete'|'failed'|'cancelled';stage:string;progress:number;path?:string;url?:string;frames?:number;width?:number;height?:number;quality?:'1080'|'4k';savedPath?:string;saveError?:string;transparent?:boolean;cleanupError?:string;recordError?:string;recoveryPath?:string;downloadUrl?:string;filename?:string};
type SavePicker=(options:{suggestedName:string;types:{description:string;accept:Record<string,string[]>}[]})=>Promise<FileSystemFileHandle>;
type Receipt={path:string;downloading?:boolean;warning?:string};
let current:LiteratureRenderStatus|undefined;

async function render(action:'poll'|'start'|'cancel',document?:LiteratureDocument,destination?:string){
 current=await request<LiteratureRenderStatus>('/render',json('POST',{action,...(document?{document,destination}:{})}));
 return current;
}
export const checkLiteratureRuntime=()=>request<{ready:boolean;message:string}>('/render',json('POST',{action:'status'}));
export const pollLiteratureRender=()=>render('poll');
export const chooseLiteratureDestination=(document:LiteratureDocument,locale=window.document.documentElement.lang)=>request<string|null>('/render',json('POST',{
 action:'choose-destination',name:document.project.name,extension:document.project.background==='transparent'?'mov':'mp4',locale:locale==='zh'?'zh-CN':['en','zh-CN','ja','de','fr','es'].includes(locale)?locale:'en',
}));
export const startLiteratureRender=(document:LiteratureDocument,destination:string)=>render('start',document,destination);
export const cancelLiteratureRender=()=>render('cancel');
export const revealLiteratureRender=()=>request<void>('/render',json('POST',{action:'reveal'}));

export async function saveLiteratureRender():Promise<Receipt|null>{
 const result=current;
 if(result?.state!=='complete'||!result.downloadUrl)throw Error('成片已不可用，请重新导出。');
 const url=new URL(result.downloadUrl,location.href);
 if(url.origin!==location.origin||!url.pathname.startsWith('/api/final-literature/'))throw Error('成片地址无效，请重新导出。');
 const extension=result.transparent?'.mov':'.mp4';
 const filename=result.filename||ui('文献动效')+extension;
 const picker=(window as Window&{showSaveFilePicker?:SavePicker}).showSaveFilePicker;
 if(typeof picker==='function'){
  let handle:FileSystemFileHandle|undefined;
  try{
   handle=await picker.call(window,{suggestedName:filename,types:[{description:locale.value==='zh'?(result.transparent?'透明 QuickTime 视频':'MP4 视频'):tr(result.transparent?'QuickTime video with alpha':'MP4 video'),accept:{[result.transparent?'video/quicktime':'video/mp4']:[extension]}}]});
  }catch(error){
   if(error instanceof DOMException&&error.name==='AbortError')return null;
   if(!(error instanceof DOMException&&error.name==='SecurityError'))throw error;
  }
  if(handle){
   const response=await fetch(url);
   if(!response.ok||!response.body)throw Error('成片读取失败，请重试保存。');
   await response.body.pipeTo(await handle.createWritable());
   return {path:handle.name};
  }
 }
 const link=document.createElement('a');
 link.href=url.href;
 link.download=filename;
 document.body.append(link);
 link.click();
 link.remove();
 return {path:filename,downloading:true};
}
