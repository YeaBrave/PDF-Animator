import http from 'node:http';
import {randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {createReadStream} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {fork,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createFinalLiteratureApi} from './final-literature.mjs';
import {normalizeProject,getDuration,buildCompositionProps} from '../shared/project.mjs';
import {normalizeLiteratureProject,getLiteratureDuration,getLiteratureFps,buildLiteratureProps} from '../shared/literature.mjs';
import {normalizeEditorProject,getEditorDuration,getEditorFps,buildEditorProps} from '../shared/literature-v3.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const MiB=1024*1024;
const executeFile=promisify(execFile),run=(command,args,opts)=>executeFile(command,args,{windowsHide:true,...opts});
const terminal=new Set(['completed','failed','cancelled']);
const drafts=new Set(['draft','literature-draft','literature-v3-draft']);
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
function requireId(id){if(typeof id!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(id))throw new HttpError(400,'文件或项目编号无效');return id;}
function cleanName(value,fallback){const name=typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim():'';return Array.from(name||fallback).slice(0,120).join('');}
async function body(req,limit){const chunks=[];let size=0;for await(const part of req){size+=part.length;if(size>limit)throw new HttpError(413,'文件超过允许的大小');chunks.push(part);}return Buffer.concat(chunks);}
async function jsonBody(req){try{return JSON.parse((await body(req,2*MiB)).toString('utf8'));}catch(e){if(e.status)throw e;throw new HttpError(400,'请求内容不是有效的 JSON');}}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function atomicJson(file,data){const tmp=file+'.'+randomUUID()+'.tmp';try{await fs.writeFile(tmp,JSON.stringify(data,null,2),{mode:0o600});await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}}
async function inspectPdf(bytes,details=false){if(!bytes.subarray(0,1024).includes(Buffer.from('%PDF-')))throw new HttpError(400,'请选择有效的 PDF 文件');let task;try{const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');task=getDocument({data:Uint8Array.from(bytes),useSystemFonts:true,isEvalSupported:false,disableFontFace:true});const doc=await task.promise;if(doc.numPages<1||(!details&&doc.numPages>300))throw new HttpError(400,details?'PDF 没有可用页面。':'PDF 页数需要在 1–300 页之间');if(!details)return doc.numPages;const page=await doc.getPage(1),view=page.getViewport({scale:1});return {pageCount:doc.numPages,width:view.width,height:view.height};}catch(e){if(e.status)throw e;if(e.name==='PasswordException')throw new HttpError(400,'此 PDF 需要密码，请先导出无密码副本');throw new HttpError(400,'PDF 损坏或格式不受支持，请重新导出后上传');}finally{await task?.destroy().catch(()=>{});}}
async function inspectAudio(file){try{const {stdout}=await run(process.env.PDF2VIDEO_FFPROBE||'ffprobe',['-v','error','-show_entries','stream=codec_type:format=duration','-of','json',file],{timeout:15000,maxBuffer:1024*1024});const data=JSON.parse(stdout);const duration=Number(data.format?.duration);if(!data.streams?.some(s=>s.codec_type==='audio')||!Number.isFinite(duration)||duration<=0||duration>7200)throw Error('invalid');return duration;}catch(e){if(e.code==='ENOENT')throw new HttpError(503,'音频检测需要本机 ffprobe，请安装后重试');throw new HttpError(400,'请选择有效音频，时长不超过 2 小时');}}
function audioExtension(name,mime){const ext=path.extname(name).toLowerCase();if(['.mp3','.wav','.m4a','.aac','.ogg','.flac','.aiff','.aif','.opus','.webm'].includes(ext))return ext;const types={'audio/mpeg':'.mp3','audio/wav':'.wav','audio/mp4':'.m4a','audio/ogg':'.ogg','audio/flac':'.flac'};return types[mime]||'.audio';}
function imageType(bytes){
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {ext:'.png',mime:'image/png',codec:'png'};
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return {ext:'.jpg',mime:'image/jpeg',codec:'mjpeg'};
 if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return {ext:'.webp',mime:'image/webp',codec:'webp'};
 throw new HttpError(400,'请选择 PNG、JPG 或 WebP 静态图片');
}
async function inspectImage(file,type,unlimitedDimensions=false){
 try{
  const {stdout}=await run(process.env.PDF2VIDEO_FFPROBE||'ffprobe',['-v','error','-show_entries','stream=codec_name,codec_type,width,height','-of','json',file],{timeout:15000,maxBuffer:1024*1024});
  const streams=JSON.parse(stdout).streams||[],image=streams[0];
  if(streams.length!==1||image.codec_type!=='video'||image.codec_name!==type.codec||!Number.isInteger(image.width)||!Number.isInteger(image.height)||image.width<1||image.height<1||(!unlimitedDimensions&&image.width*image.height>40000000))throw new HttpError(400,'图片尺寸需在 4000 万像素以内，且必须是静态 PNG、JPG 或 WebP');
  // Decode up to two frames: headers alone do not prove intact, static raster content.
  const decoded=await run(process.env.PDF2VIDEO_FFMPEG||'ffmpeg',['-v','error','-xerror','-err_detect','explode','-i',file,'-map','0:v:0','-frames:v','2','-f','framehash','-'],{timeout:30000,maxBuffer:1024*1024});
  if(decoded.stdout.split('\n').filter(line=>line.trim()&&!line.startsWith('#')).length!==1)throw new HttpError(400,'请上传静态单图，不使用动图');
  // FFmpeg applies EXIF orientation during decoding; use the same visible aspect as the browser.
  const dimensions=/^#dimensions\s+0:\s+(\d+)x(\d+)$/m.exec(decoded.stdout);
  if(!dimensions)throw new HttpError(400,'图片尺寸读取失败');
  return {width:Number(dimensions[1]),height:Number(dimensions[2]),pageCount:1};
 }catch(e){if(e.status)throw e;if(e.code==='ENOENT')throw new HttpError(503,'图片检测需要本机 FFmpeg 与 ffprobe');throw new HttpError(400,'图片损坏或格式不受支持，请重新导出后上传');}
}
async function sendFile(req,res,file,type,name,download=false){const stat=await fs.stat(file);const headers={'Content-Type':type,'Accept-Ranges':'bytes','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};if(download)headers['Content-Disposition']=`attachment; filename="download${path.extname(name).replace(/[^a-z0-9.]/gi,'')}"; filename*=UTF-8''${encodeURIComponent(name)}`;const range=req.headers.range;let start=0,end=stat.size-1,status=200;if(range){const match=/^bytes=(\d*)-(\d*)$/.exec(range);if(!match){res.writeHead(416,{'Content-Range':`bytes */${stat.size}`});return res.end();}if(match[1]){start=Number(match[1]);end=match[2]?Number(match[2]):end;}else{const length=Number(match[2]);start=Math.max(0,stat.size-length);}if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=stat.size||end<start){res.writeHead(416,{'Content-Range':`bytes */${stat.size}`});return res.end();}end=Math.min(end,stat.size-1);status=206;headers['Content-Range']=`bytes ${start}-${end}/${stat.size}`;}headers['Content-Length']=end-start+1;res.writeHead(status,headers);if(req.method==='HEAD')return res.end();const stream=createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);}

export async function createAppServer({root=ROOT,dataDir=path.join(root,'.local-data'),port=5198,vite=true,finalDataDir=null,renderWorker=path.join(ROOT,'server/render-worker.mjs'),inspectAudioFile=inspectAudio,chooseFinalDestination,ephemeral=false}={}){
 await fs.mkdir(dataDir,{recursive:true,mode:0o700});for(const dir of ['assets','outputs','tasks'])await fs.mkdir(path.join(dataDir,dir),{recursive:true,mode:0o700});
 const stateFile=path.join(dataDir,'library.json');let state={version:1,assets:{},projects:{},jobs:{}};
 try{state=JSON.parse(await fs.readFile(stateFile,'utf8'));if(state.version!==1||!state.assets||!state.projects||!state.jobs)throw Error('格式不符');}catch(e){if(e.code!=='ENOENT')throw Error('本地资料库读取失败，原文件已保留：'+e.message);}
 for(const job of Object.values(state.jobs)){if(!terminal.has(job.status)){job.status='failed';job.error='上次渲染被中断，请重新生成';job.updatedAt=Date.now();}}
 // Only abandoned, server-owned task folders are removed; original uploaded files remain intact.
 for(const entry of await fs.readdir(path.join(dataDir,'tasks'))){if(/^[a-f\d-]{36}$/.test(entry))await fs.rm(path.join(dataDir,'tasks',entry),{recursive:true,force:true});}
 let transaction=Promise.resolve();const update=fn=>{const operation=transaction.then(async()=>{const draft=structuredClone(state);const result=fn(draft);await atomicJson(stateFile,draft);state=draft;return result;});transaction=operation.catch(()=>{});return operation;};
 await update(()=>{});
 const finalLiterature=finalDataDir&&createFinalLiteratureApi({root,dataDir:finalDataDir,body,atomicJson,json,sendFile,inspectPdf,imageType,inspectImage,HttpError,chooseDestination:chooseFinalDestination});
 const token=randomBytes(32).toString('hex');let actualPort=port,closing=false,active=null,viteServer=null;
 const assetView=a=>({id:a.id,kind:a.kind,name:a.name,size:a.size,pageCount:a.pageCount,width:a.width,height:a.height,duration:a.duration,system:a.system||false,url:a.kind==='image-set'?'':`/api/assets/${a.id}/file`,...(a.kind==='image-set'?{pages:a.items.map((id,i)=>{const image=state.assets[id];return {number:i+1,id,width:image.width,height:image.height,url:`/api/assets/${id}/file`};})}:{})});
 const jobView=j=>({id:j.id,projectVersion:j.projectVersion||1,status:j.status,progress:j.progress,phase:j.phase,error:j.error,createdAt:j.createdAt,updatedAt:j.updatedAt,name:j.name,frames:j.frames,width:j.width,height:j.height,fps:j.fps||30,size:j.size,extension:j.extension||'mp4',mime:j.mime||'video/mp4',format:j.format||'H.264',transparent:j.transparent||false,downloadUrl:j.status==='completed'?`/api/jobs/${j.id}/file`:null});
 const projectSummary=p=>({id:p.id,name:p.name,createdAt:p.createdAt,updatedAt:p.updatedAt,version:p.project.version,pdfAssetId:p.project.pdfAssetId,assetId:p.project.assetId,sourceKind:p.project.sourceKind,sceneCount:p.project.version===3?p.project.shots.length:p.project.version===2?p.project.cues.length:p.project.script.length,durationInFrames:p.project.version===3?getEditorDuration(p.project):p.project.version===2?getLiteratureDuration(p.project):getDuration(p.project)});
 function checkProject(input){
  if(input?.version===3){
   const asset=state.assets[requireId(input.assetId??'')];if(!asset||!['pdf','image','image-set'].includes(asset.kind))throw new HttpError(400,'文献素材不存在，请重新上传');
   if(input.sourceKind!==asset.kind)throw new HttpError(400,'素材类型与项目不一致');
   try{return normalizeEditorProject(input,{pageCount:asset.pageCount,assetIds:new Set(Object.keys(state.assets)),sourceKind:asset.kind});}catch(e){throw new HttpError(400,e.message);}
  }
  if(input?.version===2){
   const asset=state.assets[requireId(input.assetId??'')];if(!asset||!['pdf','image'].includes(asset.kind))throw new HttpError(400,'文献素材不存在，请重新上传');
   if(input.sourceKind!==asset.kind)throw new HttpError(400,'素材类型与项目不一致');
   try{return normalizeLiteratureProject(input,{pageCount:asset.pageCount,assetIds:new Set(Object.keys(state.assets)),sourceKind:asset.kind});}catch(e){throw new HttpError(400,e.message);}
  }
  const pdf=state.assets[requireId(input?.pdfAssetId??'')];if(!pdf||pdf.kind!=='pdf')throw new HttpError(400,'PDF 素材不存在，请重新上传');if(input.audioAssetId){const a=state.assets[requireId(input.audioAssetId)];if(!a||a.kind!=='audio')throw new HttpError(400,'音频素材不存在，请重新上传');}try{return normalizeProject(input,{pageCount:pdf.pageCount,assetIds:new Set(Object.keys(state.assets))});}catch(e){throw new HttpError(400,e.message);}
 }
 async function registerDemo(){const file=path.join(root,'public/demo.pdf');try{await fs.access(file);}catch{return;}if(state.assets['demo-pdf'])return;const bytes=await fs.readFile(file);const pageCount=await inspectPdf(bytes);const stored='demo-pdf.pdf';await fs.writeFile(path.join(dataDir,'assets',stored),bytes,{mode:0o600});await update(d=>{d.assets['demo-pdf']={id:'demo-pdf',kind:'pdf',name:'文档展示示例.pdf',size:bytes.length,pageCount,file:stored,mime:'application/pdf',system:true,createdAt:Date.now()};});}
 await registerDemo();
 function stopChild(child,signal='SIGTERM'){if(!child?.pid)return;try{if(process.platform==='win32')child.kill(signal);else process.kill(-child.pid,signal);}catch(e){if(e.code!=='ESRCH')console.error(e.message);}}
 async function startRender(project){
 if(active)throw new HttpError(409,'已有视频正在生成，请等待完成或先取消');
 const editor=project.version===3,literature=editor||project.version===2,transparent=literature&&project.background==='transparent',resolution=literature?1080:project.output.resolution;
 const id=randomUUID(),job={id,projectVersion:project.version,status:'queued',progress:0,phase:'准备生成',name:cleanName(project.title||project.name,'文献动效'),createdAt:Date.now(),updatedAt:Date.now(),frames:editor?getEditorDuration(project):literature?getLiteratureDuration(project):getDuration(project),fps:editor?getEditorFps(project):literature?getLiteratureFps(project):30,width:resolution===720?1280:1920,height:resolution,extension:transparent?'mov':'mp4',mime:transparent?'video/quicktime':'video/mp4',format:transparent?'ProRes 4444':'H.264',transparent};
 let resolveDone;const done=new Promise(resolve=>resolveDone=resolve);active={id,child:null,cancelled:false,done,cancel:()=>{if(active?.id===id)active.cancelled=true;}};
 const task=path.join(dataDir,'tasks',id);try{
 await fs.mkdir(task);await update(d=>{d.jobs[id]=job;});const renderPublic=path.join(task,'public');await fs.cp(path.join(root,'public'),renderPublic,{recursive:true});await fs.mkdir(path.join(renderPublic,'render-assets'));
 const source=state.assets[literature?project.assetId:project.pdfAssetId],pageSources={},aspectRatios={};let sourceUrl='';
 if(source.kind==='image-set'){
  for(const page of project.pages){const image=state.assets[source.items[page-1]],name=`page-${page}${path.extname(image.file)}`;await fs.copyFile(path.join(dataDir,'assets',image.file),path.join(renderPublic,'render-assets',name));pageSources[page]='/render-assets/'+name;aspectRatios[page]=image.width/image.height;}
  sourceUrl=pageSources[project.pages[0]];
 }else{const sourceName='document'+path.extname(source.file);sourceUrl='/render-assets/'+sourceName;await fs.copyFile(path.join(dataDir,'assets',source.file),path.join(renderPublic,'render-assets',sourceName));}
 let audioUrl;if(!literature&&project.audioAssetId){const audioFile=state.assets[project.audioAssetId].file;const audioName='music'+path.extname(audioFile);await fs.copyFile(path.join(dataDir,'assets',audioFile),path.join(renderPublic,'render-assets',audioName));audioUrl='/render-assets/'+audioName;}
 const props=editor?buildEditorProps(project,{sourceUrl,width:source.width,height:source.height,pageSources,aspectRatios}):literature?buildLiteratureProps(project,{sourceUrl,width:source.width,height:source.height}):buildCompositionProps(project,{pdfUrl:sourceUrl,audioUrl});
 const config={root,task,props,frames:job.frames,resolution,crf:literature?18:project.output.crf,compositionId:editor?'LiteraturePreset':literature?(project.presetId?'LiteraturePreset':'LiteratureMotion'):'PdfShowcase',transparent,extension:job.extension,browserExecutable:process.env.PDF2VIDEO_CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'};await atomicJson(path.join(task,'input.json'),config);
 if(active.cancelled){await fs.rm(task,{recursive:true,force:true});await update(d=>{Object.assign(d.jobs[id],{status:'cancelled',phase:'已取消',updatedAt:Date.now()});});active=null;resolveDone();return jobView(state.jobs[id]);}
 const child=fork(renderWorker,[path.join(task,'input.json')],{cwd:root,execArgv:[],windowsHide:true,stdio:['ignore','pipe','pipe','ipc'],detached:process.platform!=='win32'});active.child=child;let diagnostic='',killTimer;const capture=chunk=>{diagnostic=(diagnostic+String(chunk)).slice(-6000);};child.stdout.on('data',capture);child.stderr.on('data',capture);child.on('message',message=>{if(!message||typeof message!=='object'||active?.id!==id||active.cancelled)return;const value=state.jobs[id];if(message.type==='progress'&&value){value.status='rendering';value.progress=Math.max(value.progress,Math.min(99,Number(message.progress)||0));value.phase=cleanName(message.phase,'渲染中');value.updatedAt=Date.now();}});child.on('error',error=>{diagnostic+='\n'+error.message;});
 child.once('close',async code=>{clearTimeout(killTimer);const cancelled=active?.id===id&&active.cancelled;let final;try{if(cancelled){stopChild(child,'SIGKILL');final={status:'cancelled',phase:'已取消',updatedAt:Date.now()};}else if(code===0){const output=path.join(dataDir,'outputs',id+'.'+job.extension);await fs.rename(path.join(task,'result.'+job.extension),output);const stat=await fs.stat(output);final={status:'completed',phase:'生成完成',progress:100,size:stat.size,updatedAt:Date.now()};}else{final={status:'failed',phase:'生成失败',error:'视频生成失败，请检查文档或音频后重试。'+(diagnostic.includes('ENOSPC')?'磁盘空间不足。':''),updatedAt:Date.now()};await fs.writeFile(path.join(dataDir,'outputs',id+'.error.txt'),diagnostic,{mode:0o600});}await fs.rm(task,{recursive:true,force:true});if(active?.id===id)active=null;await update(d=>{Object.assign(d.jobs[id],final);});}catch(e){console.error('保存渲染状态失败',e);if(state.jobs[id])Object.assign(state.jobs[id],{status:'failed',error:'结果保存失败：'+e.message});}finally{await fs.rm(task,{recursive:true,force:true}).catch(()=>{});if(active?.id===id)active=null;resolveDone();}});
 active.cancel=()=>{if(active?.id!==id)return;active.cancelled=true;state.jobs[id].phase='正在取消';stopChild(child);killTimer=setTimeout(()=>stopChild(child,'SIGKILL'),2500);killTimer.unref();};return jobView(job);
 }catch(e){await fs.rm(task,{recursive:true,force:true});if(state.jobs[id])await update(d=>{Object.assign(d.jobs[id],{status:'failed',phase:'生成失败',error:'准备渲染失败：'+e.message,updatedAt:Date.now()});});active=null;resolveDone();throw e;}}
 function guard(req,mutate){const hosts=new Set([`127.0.0.1:${actualPort}`,`localhost:${actualPort}`]);if(!hosts.has(req.headers.host))throw new HttpError(403,'访问地址无效');if(req.headers['sec-fetch-site']==='cross-site')throw new HttpError(403,'仅接受本地页面请求');if(req.headers.origin&&!hosts.has(req.headers.origin.replace(/^http:\/\//,'')))throw new HttpError(403,'请求来源无效');if(mutate){const supplied=Buffer.from(String(req.headers['x-pdf2video-token']||'')),expected=Buffer.from(token);if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))throw new HttpError(403,'会话已失效，请刷新网页后重试');}}
 async function api(req,res,url){const segments=url.pathname.split('/').filter(Boolean);const method=req.method;
 if(method==='GET'&&url.pathname==='/api/session')return json(res,200,{token,transient:ephemeral,assets:Object.values(state.assets).map(assetView),projects:Object.values(state.projects).filter(p=>!drafts.has(p.id)).map(projectSummary).sort((a,b)=>b.updatedAt-a.updatedAt),jobs:Object.values(state.jobs).slice(-30).map(jobView).reverse(),demoAssetId:state.assets['demo-pdf']?'demo-pdf':null});
 if(method==='POST'&&url.pathname==='/api/assets'){
  const kind=req.headers['x-file-kind'];if(!['pdf','audio','image'].includes(kind))throw new HttpError(400,'请选择 PDF、图片或音频素材');
  let supplied;try{supplied=decodeURIComponent(String(req.headers['x-file-name']||''));}catch{throw new HttpError(400,'文件名格式无效');}
  const name=cleanName(path.basename(supplied),kind==='pdf'?'文档.pdf':kind==='image'?'图片':'音乐');const maximum=(kind==='pdf'?50:30)*MiB;
  if(Number(req.headers['content-length'])>maximum)throw new HttpError(413,'PDF 不超过 50 MiB，图片与音频不超过 30 MiB');
  const bytes=await body(req,maximum);if(!bytes.length)throw new HttpError(400,'文件为空');
  const id=randomUUID(),type=kind==='image'?imageType(bytes):null,suppliedMime=String(req.headers['content-type']||'application/octet-stream').split(';')[0];
  const ext=kind==='pdf'?'.pdf':type?.ext||audioExtension(name,suppliedMime);
  const mime=kind==='pdf'?'application/pdf':type?.mime||({'.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4','.aac':'audio/aac','.ogg':'audio/ogg','.flac':'audio/flac','.aiff':'audio/aiff','.aif':'audio/aiff','.opus':'audio/ogg','.webm':'audio/webm'}[ext]||'application/octet-stream');
  const file=id+ext,destination=path.join(dataDir,'assets',file);let pageCount,duration,image={};
  try{if(kind==='pdf')pageCount=await inspectPdf(bytes);await fs.writeFile(destination,bytes,{mode:0o600});if(kind==='audio')duration=await inspectAudioFile(destination);if(kind==='image')image=await inspectImage(destination,type);const asset={id,kind,name,size:bytes.length,file,mime,pageCount,duration,...image,createdAt:Date.now()};await update(d=>{d.assets[id]=asset;});return json(res,201,assetView(asset));}catch(e){await fs.rm(destination,{force:true});throw e;}
 }
 if(method==='POST'&&url.pathname==='/api/session/compact'){
  if(!ephemeral||active)throw new HttpError(409,'当前项目缓存暂不可清理');
  const input=await jsonBody(req),project=state.projects['literature-v3-draft']?.project;
  if(!project||project.version!==3||project.assetId!==input?.assetId)throw new HttpError(409,'请先保存当前项目');
  const current=state.assets[project.assetId],keep=new Set(['demo-pdf',project.assetId,...(current.kind==='image-set'?current.items:[])]);
  const removed=Object.values(state.assets).filter(a=>!keep.has(a.id));
  await update(d=>{for(const asset of removed)delete d.assets[asset.id];for(const id of Object.keys(d.projects))if(id!=='literature-v3-draft')delete d.projects[id];d.jobs={};});
  for(const asset of removed)if(asset.file)await fs.rm(path.join(dataDir,'assets',asset.file),{force:true});
  for(const file of await fs.readdir(path.join(dataDir,'outputs')))await fs.rm(path.join(dataDir,'outputs',file),{force:true});
  return json(res,200,{removed:removed.length});
 }
 if(method==='POST'&&url.pathname==='/api/image-sets'){
  const input=await jsonBody(req),ids=input?.imageIds;
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw new HttpError(400,'请选择有效的图片序列');
  const images=ids.map(id=>state.assets[requireId(id)]);
  if(images.some(a=>!a||a.kind!=='image'))throw new HttpError(400,'图片序列包含无效素材');
  const id=randomUUID(),asset={id,kind:'image-set',name:`图片序列（${ids.length} 张）`,size:images.reduce((sum,a)=>sum+a.size,0),pageCount:ids.length,items:ids,createdAt:Date.now()};
  await update(d=>{d.assets[id]=asset;});return json(res,201,assetView(asset));
 }
 if(segments[1]==='assets'&&segments.length===4&&segments[3]==='file'&&['GET','HEAD'].includes(method)){const asset=state.assets[requireId(segments[2])];if(!asset||asset.kind==='image-set')throw new HttpError(404,'素材不存在');return sendFile(req,res,path.join(dataDir,'assets',asset.file),asset.mime,asset.name);}
 if(url.pathname==='/api/projects'&&method==='GET')return json(res,200,{projects:Object.values(state.projects).filter(p=>!drafts.has(p.id)).map(projectSummary).sort((a,b)=>b.updatedAt-a.updatedAt)});
 if(segments[1]==='projects'&&segments.length===3){const id=requireId(segments[2]);if(method==='GET'){const saved=state.projects[id];if(!saved)throw new HttpError(404,'项目不存在');return json(res,200,saved);}if(method==='PUT'){const input=await jsonBody(req);const project=checkProject(input.project);const savedProjectId=input.savedProjectId==null?null:requireId(input.savedProjectId);if(drafts.has(savedProjectId))throw new HttpError(400,'草稿不能引用自身');const now=Date.now();const result=await update(d=>{const previous=d.projects[id];return d.projects[id]={id,savedProjectId,name:cleanName(input.name||project.name||project.title,'未命名 PDF 视频'),project,createdAt:previous?.createdAt??now,updatedAt:now};});return json(res,200,result);}if(method==='DELETE'){if(!state.projects[id])throw new HttpError(404,'项目不存在');await update(d=>{delete d.projects[id];});return json(res,200,{deleted:true});}}
 if(url.pathname==='/api/render'&&method==='POST'){const input=await jsonBody(req);return json(res,202,await startRender(checkProject(input.project)));}
 if(segments[1]==='jobs'&&segments.length>=3){const id=requireId(segments[2]);const job=state.jobs[id];if(!job)throw new HttpError(404,'生成任务不存在');if(method==='GET'&&segments.length===3)return json(res,200,jobView(job));if(method==='POST'&&segments.length===4&&segments[3]==='cancel'){if(active?.id===id)active.cancel?.();return json(res,200,jobView(state.jobs[id]));}if(['GET','HEAD'].includes(method)&&segments.length===4&&segments[3]==='file'){if(job.status!=='completed')throw new HttpError(409,'视频尚未生成完成');return sendFile(req,res,path.join(dataDir,'outputs',id+'.'+(job.extension||'mp4')),job.mime||'video/mp4',job.name+'.'+(job.extension||'mp4'),url.searchParams.get('inline')!=='1');}}
 throw new HttpError(404,'未找到此接口');
 }
 const server=http.createServer(async(req,res)=>{try{guard(req,!['GET','HEAD','OPTIONS'].includes(req.method));const url=new URL(req.url,`http://127.0.0.1:${actualPort}`);if(url.pathname.startsWith('/api/final-literature/')){if(!finalLiterature)throw new HttpError(404,'未找到此接口');return await finalLiterature.route(req,res,url);}if(url.pathname.startsWith('/api/'))return await api(req,res,url);if(viteServer){if(!finalLiterature&&['/','/index.html'].includes(url.pathname))req.url='/legacy-editor.html'+url.search;viteServer.middlewares(req,res,()=>{res.writeHead(404);res.end('页面不存在');});return;}if(vite&&process.env.NODE_ENV==='production'&&['GET','HEAD'].includes(req.method)){const decoded=decodeURIComponent(url.pathname);const dist=path.resolve(root,'dist'),entry=path.join(dist,finalLiterature?'index.html':'legacy-editor.html');const requested=!finalLiterature&&decoded==='/index.html'?entry:path.resolve(root,'dist','.'+decoded);if(!requested.startsWith(dist+path.sep)&&requested!==dist)throw new HttpError(404,'页面不存在');let file=requested;try{if(!(await fs.stat(file)).isFile())file=entry;}catch{file=entry;}const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.pdf':'application/pdf','.wasm':'application/wasm','.ttf':'font/ttf','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png'}[path.extname(file)]||'application/octet-stream';return await sendFile(req,res,file,mime,path.basename(file));}res.writeHead(404);res.end('页面不存在');}catch(e){if(res.headersSent){res.destroy();return;}if(!e.status)console.error(e);json(res,e.status||500,{error:e.status?e.message:'本地服务处理失败，请重试'});}});server.requestTimeout=120000;server.headersTimeout=30000;
 if(vite&&process.env.NODE_ENV!=='production'){
  const {createServer}=await import('vite');
  const privateGlobs=[dataDir,finalDataDir].filter(Boolean).map(dir=>path.join(dir,'**'));
  viteServer=await createServer({root,server:{middlewareMode:true,hmr:{server},watch:{ignored:privateGlobs},fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.literature-final-data/**','**/.local-data/**','**/.session-cache/**',...privateGlobs]}},appType:'spa'});
 }
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});actualPort=server.address().port;
 return {server,url:`http://127.0.0.1:${actualPort}`,token,async close(){if(closing)return;closing=true;if(active){const pending=active.done;active.cancel?.();await pending;}await finalLiterature?.close();await transaction;await viteServer?.close();server.closeIdleConnections?.();await new Promise(resolve=>server.close(resolve));if(ephemeral)await fs.rm(dataDir,{recursive:true,force:true});},getState:()=>structuredClone(state)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const sessions=path.join(ROOT,'.session-cache');await fs.mkdir(sessions,{recursive:true,mode:0o700});
 for(const name of await fs.readdir(sessions)){
  if(!/^session-[a-f\d-]{36}$/.test(name))continue;const dir=path.join(sessions,name);
  try{const owner=JSON.parse(await fs.readFile(path.join(dir,'owner.json'),'utf8'));if(owner.app!=='literature-v3')continue;try{process.kill(owner.pid,0);continue;}catch(e){if(e.code!=='ESRCH')continue;}await fs.rm(dir,{recursive:true,force:true});}catch{}
 }
 const dataDir=path.join(sessions,'session-'+randomUUID());await fs.mkdir(dataDir,{mode:0o700});await fs.writeFile(path.join(dataDir,'owner.json'),JSON.stringify({app:'literature-v3',pid:process.pid}),{mode:0o600});
 const app=await createAppServer({port:Number(process.env.PORT)||5198,dataDir,finalDataDir:path.join(ROOT,'.literature-final-data'),ephemeral:true});console.log(`PDF 视频制作器已启动：${app.url}`);
 let stopping=false;for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{if(stopping)return;stopping=true;await app.close();process.exit(0);});
}
