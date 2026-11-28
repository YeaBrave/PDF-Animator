import {request} from './literature-web-api';

type Module='literature-animation';
export type WorkbenchFile={name:string;path:string;url:string;mime?:string;width?:number;height?:number};
const MiB=1024*1024,maxBatchBytes=3*1024*MiB;
let scope:AbortController|undefined;
const signal=()=>(scope??=new AbortController()).signal;

function openPicker(extensions:string[],multiple:boolean,active:AbortSignal):Promise<File[]>{
 active.throwIfAborted();
 return new Promise((resolve,reject)=>{
  const input=document.createElement('input');
  input.type='file';
  input.accept=extensions.map(ext=>'.'+ext).join(',');
  input.multiple=multiple;
  input.hidden=true;
  input.dataset.literatureFilePicker='';
  const cleanup=()=>{
   active.removeEventListener('abort',abort);
   input.remove();
  };
  const abort=()=>{cleanup();reject(active.reason);};
  input.addEventListener('change',()=>{const files=Array.from(input.files??[]);cleanup();resolve(files);},{once:true});
  input.addEventListener('cancel',()=>{cleanup();resolve([]);},{once:true});
  active.addEventListener('abort',abort,{once:true});
  document.body.append(input);
  try{input.click();}
  catch(error){cleanup();reject(error);}
 });
}

async function choose(extensions:string[],multiple:boolean,beforeUpload?:()=>Promise<void>):Promise<WorkbenchFile[]>{
 const active=signal();
 const files=await openPicker(extensions,multiple,active);
 if(!files.length)return [];
 if(files.reduce((total,file)=>total+file.size,0)>maxBatchBytes)throw Error('素材总大小不得超过3 GiB。');
 for(const file of files){
  const ext=file.name.split('.').pop()?.toLowerCase()??'';
  if(!extensions.includes(ext))throw Error('素材格式不受支持，请选择 PDF、PNG、JPEG 或 SVG。');
  const limit=ext==='pdf'?50:30;
  if(!file.size||file.size>limit*MiB)throw Error(`请选择非空文件；${ext==='pdf'?'PDF':'图片'}上限 ${limit} MiB。`);
 }
 await beforeUpload?.();
 const uploaded:WorkbenchFile[]=[];
 for(const file of files){
  active.throwIfAborted();
  uploaded.push(await request('/assets',{
   method:'POST',headers:{'Content-Type':'application/octet-stream','x-file-name':encodeURIComponent(file.name)},body:file,signal:active,
  }));
 }
 return uploaded;
}

export async function pickWorkbenchFile(_module:Module,extensions:string[],beforeUpload?:()=>Promise<void>):Promise<WorkbenchFile|null>{
 return (await choose(extensions,false,beforeUpload))[0]??null;
}

export function pickWorkbenchFiles(_module:Module,extensions:string[],beforeUpload?:()=>Promise<void>):Promise<WorkbenchFile[]>{
 return choose(extensions,true,beforeUpload);
}

export function restoreWorkbenchFile(_module:Module,path:string):Promise<WorkbenchFile>{
 return request('/assets/'+encodeURIComponent(path)+'/meta',{signal:signal()});
}

export async function disposeWorkbenchModule(_module:Module):Promise<void>{
 scope?.abort();
 scope=undefined;
}
