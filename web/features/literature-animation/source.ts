// 文献素材的原生副本读取与页面绘制；PDF worker/字体/WASM离线，离页取消并销毁代理。
import {getDocument,GlobalWorkerOptions,type PDFDocumentProxy,type RenderTask} from 'pdfjs-dist';
import {pickWorkbenchFiles,restoreWorkbenchFile,type WorkbenchFile} from '@/services/media-workbench-service';
import type {LiteratureSource} from '@/services/literature-animation-service';
const base=new URL('literature-animation/pdfjs/',document.baseURI).href;
GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
const pdfOptions={cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',isEvalSupported:false,enableHWA:true};
export type LiteratureSession={source:LiteratureSource;sourceUrl:string;pageSources:Record<number,string>;ratios:Record<number,number>;pdfPages:Record<number,number>;drawPage:(page:number,canvas:HTMLCanvasElement,width:number,renderSignal?:AbortSignal)=>Promise<void>;dispose:()=>Promise<void>};
export async function chooseLiteratureSource(signal:AbortSignal,beforeUpload?:()=>Promise<void>,previous?:LiteratureSource):Promise<LiteratureSession|null>{
 const added=await pickWorkbenchFiles('literature-animation',['pdf','jpeg','jpg','png','svg','webp'],beforeUpload);
 if(!added.length)return null;
 const files:WorkbenchFile[]=[];
 for(const f of previous?.files??[])files.push({...await restoreWorkbenchFile('literature-animation',f.path),name:f.name});
 return openFiles([...files,...added],signal,previous?.id);
}
export async function restoreLiteratureSource(source:LiteratureSource,signal:AbortSignal){
 const files:WorkbenchFile[]=[];
 for(const file of source.files){signal.throwIfAborted();files.push({...await restoreWorkbenchFile('literature-animation',file.path),name:file.name});}
 const session=await openFiles(files,signal,source.id);
 if(session.source.kind!==source.kind||session.source.pageCount!==source.pageCount){await session.dispose();throw Error('已存素材页数或类型不符，原工程保留，请重新选择素材。');}
 return session;
}
async function openFiles(files:WorkbenchFile[],signal:AbortSignal,id:string=crypto.randomUUID()):Promise<LiteratureSession>{
 signal.throwIfAborted();let closed=false;
 const tasks=new Set<RenderTask>(),images=new Set<HTMLImageElement>(),ratios:Record<number,number>={},pageSources:Record<number,string>={},pdfPages:Record<number,number>={};
 const docs=new Map<number,PDFDocumentProxy>(),loaders=new Set<ReturnType<typeof getDocument>>();
 async function dispose(){if(closed)return;closed=true;signal.removeEventListener('abort',abort);for(const t of tasks)t.cancel();for(const img of images){img.onload=img.onerror=null;img.src='';}await Promise.all([...loaders].map(t=>t.destroy()));}
 const abort=()=>{void dispose().catch(()=>{});};signal.addEventListener('abort',abort,{once:true});
 try{
  const info:LiteratureSource['files']=[];let count=0;
  for(const file of files){
   signal.throwIfAborted();
   if(file.path.toLowerCase().endsWith('.pdf')){
    const response=await fetch(file.url,{signal});if(!response.ok)throw Error('PDF读取失败，请重新选择文件');
    const loader=getDocument({...pdfOptions,data:new Uint8Array(await response.arrayBuffer())});loaders.add(loader);
    const pdf=await timed(loader.promise,()=>void loader.destroy(),60000,'PDF读取超时，请重新导出或拆分文档后重试。');if(pdf.numPages<1)throw Error('PDF 没有可用页面。');
    for(let local=1;local<=pdf.numPages;local++){signal.throwIfAborted();const page=await pdf.getPage(local),v=page.getViewport({scale:1});count++;ratios[count]=v.width/v.height;docs.set(count,pdf);pdfPages[count]=local;pageSources[count]=file.url;if(local===1)info.push({name:file.name,path:file.path,width:v.width,height:v.height});page.cleanup();}
   }else{
    const img=new Image();images.add(img);img.src=file.url;await timed(img.decode(),()=>{img.src='';},30000,'图片读取超时，请重新选择文件。');signal.throwIfAborted();
    const width=file.width||img.naturalWidth,height=file.height||img.naturalHeight;if(!(width>0&&height>0))throw Error('图片尺寸无效');
    ++count;ratios[count]=width/height;pageSources[count]=file.url;info.push({name:file.name,path:file.path,width,height});img.src='';images.delete(img);
   }
  }
  const source:LiteratureSource={id,kind:docs.size?(files.length===1?'pdf':'mixed'):files.length===1?'image':'image-set',pageCount:count,files:info};
  return {source,sourceUrl:files[0].url,pageSources,ratios,pdfPages,dispose,async drawPage(page,canvas,width,renderSignal){
   renderSignal?.throwIfAborted();
   if(closed||signal.aborted)throw new DOMException('素材已释放','AbortError');
   if(!Number.isInteger(page)||page<1||page>source.pageCount)throw Error('页码超出范围');
   if(!Number.isFinite(width)||width<=0)throw Error('页面预览尺寸无效，请重新打开框选。');
   width=Math.max(1,Math.round(width));const height=Math.ceil(width/ratios[page]);
   if(width>8192||(docs.has(page)&&(height>8192||width*height>16*1024*1024)))throw Error('页面预览尺寸过大，请缩小查看比例后重试。');
   const renderHeight=Math.max(1,Math.min(8192,height,Math.floor(16*1024*1024/width)));
   const pdf=docs.get(page);if(pdf){const doc=await pdf.getPage(pdfPages[page]);if(closed)return;const viewport=doc.getViewport({scale:Math.max(1,width)/doc.getViewport({scale:1}).width});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const context=canvas.getContext('2d');if(!context)throw Error('页面画布初始化失败');const task=doc.render({canvasContext:context,canvas,viewport});tasks.add(task);const cancel=()=>task.cancel();renderSignal?.addEventListener('abort',cancel,{once:true});if(renderSignal?.aborted)cancel();try{await task.promise;renderSignal?.throwIfAborted();}catch(error){renderSignal?.throwIfAborted();throw error;}finally{renderSignal?.removeEventListener('abort',cancel);tasks.delete(task);}}
   else{canvas.width=Math.max(1,Math.round(width));canvas.height=renderHeight;const context=canvas.getContext('2d');if(!context)throw Error('图片画布初始化失败');context.clearRect(0,0,canvas.width,canvas.height);const image=new Image();images.add(image);const cancel=()=>{image.src='';};renderSignal?.addEventListener('abort',cancel,{once:true});try{image.src=pageSources[page];if(renderSignal?.aborted)cancel();await timed(image.decode(),cancel,30000,'图片读取超时，请重新选择文件。');renderSignal?.throwIfAborted();if(closed||signal.aborted)return;context.drawImage(image,0,0,canvas.width,canvas.height);}catch(error){renderSignal?.throwIfAborted();throw error;}finally{renderSignal?.removeEventListener('abort',cancel);image.src='';images.delete(image);}}
  }};
 }catch(error){await dispose().catch(()=>{});if(signal.aborted)signal.throwIfAborted();if((error as {name?:string})?.name==='PasswordException')throw Error('PDF需要密码，请先导出无密码副本。');throw error;}
}

async function timed<T>(task:Promise<T>,cancel:()=>void,ms:number,message:string):Promise<T>{let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([task,new Promise<never>((_,reject)=>{timer=setTimeout(()=>{cancel();reject(Error(message));},ms);})]);}finally{clearTimeout(timer);}}
