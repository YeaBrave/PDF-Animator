// 受管文献渲染：原Composition/Remotion4.0.409，素材服务仅回环随机能力路径；取消关闭浏览器与所有服务。
import fs from 'node:fs/promises';import path from 'node:path';import http from 'node:http';import {createReadStream} from 'node:fs';import {randomBytes,createHash} from 'node:crypto';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {resolveLiteratureOutput} from '../../web/features/literature-animation/core/shared/frame.mjs';
const execute=promisify(execFile);
export async function createMediaServer(root,files){
 const secret=randomBytes(32).toString('hex'),routes=new Map(files.map((name,i)=>[`/${secret}/${i}`,name]));
 const server=http.createServer((req,res)=>{const name=routes.get(req.url);const origin=req.headers.origin;
  if(origin&&!/^http:\/\/localhost:\d+$/.test(origin)&&!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)){res.writeHead(403).end();return;}
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return;}if(!name){res.writeHead(404).end();return;}
  res.setHeader('Cache-Control','no-store');if(origin)res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Type',name.endsWith('.svg')?'image/svg+xml':name.endsWith('.pdf')?'application/pdf':name.endsWith('.png')?'image/png':name.endsWith('.webp')?'image/webp':'image/jpeg');
  if(name.endsWith('.svg'))res.setHeader('Content-Security-Policy',"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:");
  if(req.method==='HEAD'){res.end();return;}const stream=createReadStream(path.join(root,name));stream.on('error',()=>{res.destroy();});stream.pipe(res);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});const port=server.address().port;
 return {urls:files.map((_,i)=>`http://127.0.0.1:${port}/${secret}/${i}`),async close(){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}
export function resolveRenderProject(contract,document){
 const source=document.source,hasFrame=typeof contract.resolveLiteratureFrame==='function';let input=document.project;
 if(input?.outputQuality!==undefined){resolveLiteratureOutput(input);input={...input};delete input.outputQuality;}
 if(!hasFrame&&input?.frameAspectRatio!==undefined){
  if(input.frameAspectRatio!=='16:9')throw Error('文献渲染应用版本不支持此画幅，请更新后重新导出。');
  input={...input};delete input.frameAspectRatio;
 }
 if(Array.isArray(input?.shots)&&input.shots.some(shot=>shot?.mark!==undefined)&&typeof contract.resolveEditorMark!=='function')throw Error('文献渲染应用版本不支持此标注样式，请更新后重新导出。');
 const project=contract.normalizeEditorProject(input,{pageCount:source.pageCount,assetIds:[source.id],sourceKind:source.kind});
 return {project,frame:hasFrame?contract.resolveLiteratureFrame(project):{aspectRatio:'16:9',width:1920,height:1080}};
}
export function verifyOutput(probe,frames,transparent,frame={width:1920,height:1080}){const v=probe.streams?.find(s=>s.codec_type==='video');if(!v||v.width!==frame.width||v.height!==frame.height||v.r_frame_rate!=='60/1'||Number(v.nb_read_frames)!==frames||v.codec_name!==(transparent?'prores':'h264')||(transparent&&!String(v.pix_fmt).startsWith('yuva')))throw Error('视频解码检查不通过，作品未发布，请重试。');}
async function run(task){
 let browser,media,cancel;let interrupted=false,reportQueue=Promise.resolve();const config=JSON.parse(await fs.readFile(path.join(task,'settings.json'),'utf8'));
 const report=async(state,progress,stage,extra={})=>{const value={state,progress,stage,projectVersion:3,...extra};await fs.writeFile(path.join(task,'status.next'),JSON.stringify(value));await fs.rename(path.join(task,'status.next'),path.join(task,'status.json'));};
 const stop=()=>{interrupted=true;cancel?.();};process.once('SIGTERM',stop);process.once('SIGINT',stop);
 try{
  const payload=config.payload??config.runtime;
  const require=createRequire(path.join(config.runtime,'package.json')),contract=require(path.join(payload,'contract.cjs'));
  const document=config.document,source=document.source,{project,frame}=resolveRenderProject(contract,document);
  const output=resolveLiteratureOutput(document.project);
  const frames=contract.getEditorDuration(project),transparent=project.background==='transparent';if(!Number.isSafeInteger(frames)||frames<1||frames>18000)throw Error('文献视频最长5分钟，请减少页数或聚焦时长。');
  const names=[];let total=0;for(const [i,file] of source.files.entries()){
   const name=`input-${i}${path.extname(file.path)}`,filePath=path.join(task,name),stat=await fs.lstat(filePath);if(!stat.isFile()||stat.isSymbolicLink()||stat.size<1||(total+=stat.size)>3*1024**3)throw Error('文献素材超限或不完整，请重新导入。');
   const sha=createHash('sha256');for await(const bytes of createReadStream(filePath))sha.update(bytes);if(sha.digest('hex')!==path.basename(file.path,path.extname(file.path)))throw Error('文献素材校验失败，请重新导入。');names.push(name);
  }
  await report('running',1,'准备渲染资源');media=await createMediaServer(task,names);
  const pageSources={},aspectRatios={},pdfPages={};let pg=0;
  for(const [i,f] of source.files.entries()){
   if(source.kind==='mixed'&&names[i].endsWith('.pdf')){
    const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');const taskDoc=getDocument({data:Uint8Array.from(await fs.readFile(path.join(task,names[i]))),isEvalSupported:false});
    try{const doc=await taskDoc.promise;for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n),v=p.getViewport({scale:1});++pg;pdfPages[pg]=n;aspectRatios[pg]=v.width/v.height;pageSources[pg]=media.urls[i];p.cleanup();}}finally{await taskDoc.destroy();}
   }else{++pg;pageSources[pg]=media.urls[i];aspectRatios[pg]=f.width/f.height;}
  }
  const props=contract.buildEditorProps(project,{sourceUrl:media.urls[0],width:source.files[0].width,height:source.files[0].height,pageSources,aspectRatios,pdfPages});
  const {openBrowser,selectComposition,renderMedia,makeCancelSignal}=require('@remotion/renderer');const cancellation=makeCancelSignal();cancel=cancellation.cancel;if(interrupted)throw Error('cancel');
  const acceleration=process.env.PDF_ANIMATOR_SOFTWARE_RENDER!=='1';
  const rendererOptions={browserExecutable:config.browser,logLevel:'error'};
  // Use the platform Chromium backend, not a forced CPU GL implementation, on desktop.
  const preferGL=acceleration&&['darwin','win32'].includes(process.platform);
  const preferEncoder=acceleration&&!transparent&&process.platform==='darwin';
  const serveUrl=path.join(payload,'bundle'),out=path.join(task,transparent?'result.mov':'result.mp4');
  async function attempt(useGL,useEncoder){
   browser=await openBrowser('chrome',{...rendererOptions,...(useGL?{chromiumOptions:{gl:'angle'}}:acceleration?{}:{chromiumOptions:{gl:'swangle'}})});
   try{
    const composition=await selectComposition({serveUrl,id:'LiteraturePreset',inputProps:props,puppeteerInstance:browser,timeoutInMilliseconds:60000,logLevel:'error'});
    if(composition.durationInFrames!==frames||composition.fps!==60||composition.width!==frame.width||composition.height!==frame.height)throw Error('渲染场景与工程不一致，请重试。');
    let last=0;
    await renderMedia({composition,serveUrl,inputProps:props,scale:output.width/frame.width,
      ...(transparent?{codec:'prores',proResProfile:'4444',pixelFormat:'yuva444p10le'}:useEncoder?
         {codec:'h264',hardwareAcceleration:'if-possible',videoBitrate:output.quality==='4k'?'44M':'16M',pixelFormat:'yuv420p'}:
         {codec:'h264',crf:18,pixelFormat:'yuv420p'}),
      outputLocation:out,puppeteerInstance:browser,cancelSignal:cancellation.cancelSignal,muted:true,concurrency:2,imageFormat:'png',timeoutInMilliseconds:60000,logLevel:'error',
      onProgress:({progress,stitchStage})=>{const n=Math.floor(10+progress*85);if(n!==last){last=n;reportQueue=reportQueue.then(()=>report('running',n,stitchStage==='muxing'?'合成视频':'逐帧生成视频'));}}});
    await reportQueue;if(interrupted)throw Error('cancel');await report('running',96,'检查视频');
    const {stdout}=await execute(config.probe,['-v','error','-count_frames','-show_streams','-of','json',out],{windowsHide:true,timeout:600000,maxBuffer:1024*1024});
    verifyOutput(JSON.parse(stdout),frames,transparent,output);
   }finally{await browser?.close({silent:true}).catch(()=>{});browser=undefined;}
  }
  try{await attempt(preferGL,preferEncoder);}
  catch(error){
   if(interrupted||!preferGL&&!preferEncoder||error.message.startsWith('渲染场景'))throw error;
   await reportQueue;await fs.rm(out,{force:true});await report('running',1,'正在切换兼容渲染');
   await attempt(false,false);
  }
  await report('complete',99,'视频已生成，正在保存',{frames,transparent,width:output.width,height:output.height,quality:output.quality});
 }catch(e){await reportQueue.catch(()=>{});await report(interrupted?'cancelled':'failed',0,interrupted?'已取消，工程保留，可重新导出。':(e.message.startsWith('文献')||e.message.startsWith('渲染场景')||e.message.startsWith('视频解码')?e.message:'渲染失败，请检查文献文件与已登记渲染环境后重试。'));process.exitCode=interrupted?130:1;
 }finally{await browser?.close({silent:true}).catch(()=>{});await media?.close();process.removeListener('SIGTERM',stop);process.removeListener('SIGINT',stop);}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){await run(path.resolve(process.argv[2]));}
