// Local HTTP host for the document-motion workbench and offline composition.
import {inspectLiteratureSvg} from './literature-svg.mjs';
import {createUpdateChecker} from './update-check.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream,existsSync} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn,execFile} from 'node:child_process';
import {createRequire} from 'node:module';
import {promisify} from 'node:util';
import {chooseNativeLiteratureDestination,inspectLiteratureDestination,publishLiteratureDestination} from './literature-destination.mjs';
import {resolveLiteratureOutput} from '../web/features/literature-animation/core/shared/frame.mjs';

const run=promisify(execFile), MiB=1024*1024, prefix='/api/final-literature';
const workerDigest='dd7d00afdbcdcc3075affa2029a6e640a7bcf8ef9a8afc4023582ebaa4f1dcb6';
const manifestDigest='28365c7562c7c1b2af3db0de95ee8638cfd0b854fe039b1c1917da25a19c56c5';
const mediaLeaf=/^[0-9a-f]{64}\.(?:pdf|png|jpg|jpeg|webp|svg)$/;
const resultLeaf=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:mp4|mov)$/;
const idPattern=/^[-\w]{1,100}$/;
const mimeTypes={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml'};
const idle={state:'idle',stage:'等待导出',progress:0};
const status=(state,stage,progress=0)=>({state,stage,progress});
const bufferSha=data=>createHash('sha256').update(data).digest('hex');
const keys=(value,allowed)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>allowed.includes(k));
const missing=e=>e.code==='ENOENT';
const adoptableDimensions=(width,height)=>Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0;
const mediaUrl=leaf=>prefix+'/assets/'+encodeURIComponent(leaf);

async function ordinaryFile(file){
 const s=await fs.lstat(file);
 if(!s.isFile()||s.isSymbolicLink())throw Error('文件身份无效，原资料保留。');
 return s;
}
async function hashFile(file){
 await ordinaryFile(file);
 const sha=createHash('sha256');
 for await(const data of createReadStream(file))sha.update(data);
 return sha.digest('hex');
}
async function readJson(file,limit,unset=null){
 try{
  const stat=await ordinaryFile(file);
  if(stat.size>limit)throw Error('记录超出限制');
  return JSON.parse(await fs.readFile(file,'utf8'));
 }catch(e){if(missing(e))return unset;throw e;}
}
async function makeDirectory(dir){
 await fs.mkdir(dir,{mode:0o700,recursive:true});
 const s=await fs.lstat(dir);
 if(!s.isDirectory()||s.isSymbolicLink())throw Error('资料目录身份无效，原资料保留。');
}

export function locateLiteratureBrowser(platform=process.platform,env=process.env,exists=existsSync){
 if(env.PDF2VIDEO_CHROME)return env.PDF2VIDEO_CHROME;
 if(platform==='darwin')return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
 if(platform==='win32'){
  const roots=[env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA].filter(Boolean);
  const paths=['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe','Chromium/Application/chrome.exe'].flatMap(relative=>roots.map(root=>path.win32.join(root,relative)));
  return paths.find(exists)||'chrome.exe';
 }
 return ['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(exists)||'/usr/bin/chromium';
}
export function createFinalLiteratureApi({root,dataDir,body,atomicJson,json,sendFile,inspectPdf,imageType,inspectImage,HttpError,chooseDestination=chooseNativeLiteratureDestination}){
 const media=path.join(dataDir,'media'),renders=path.join(dataDir,'renders'),tasks=path.join(dataDir,'tasks');
 const stateFile=path.join(dataDir,'state.json'),lastFile=path.join(dataDir,'last.json'),lockPath=path.join(tasks,'.active.lock');
 const runtime=path.join(root,'runtime/literature-animation'),worker=path.join(runtime,'worker.mjs'),payload=path.join(runtime,'payloads/layout-v4');
 const browser=locateLiteratureBrowser();
 const probe=process.env.PDF2VIDEO_FFPROBE||'ffprobe';
 const require=createRequire(path.join(root,'package.json'));
 const checkUpdates=createUpdateChecker(require(path.join(root,'package.json')).version);
 let current,remembered,selectedDestination,pickerAbort,choosing=false,closing=false,preparing=false,queue=Promise.resolve();
 const error=(code,message)=>new HttpError(code,message);
 async function dirs(){await makeDirectory(dataDir);await Promise.all([makeDirectory(media),makeDirectory(renders),makeDirectory(tasks)]);}
 async function parsed(req,limit=2*MiB){try{return JSON.parse((await body(req,limit)).toString('utf8'));}catch(e){if(e.status)throw e;throw error(400,'请求内容不是有效的 JSON');}}
 const exportType=leaf=>leaf.endsWith('.mov')?'video/quicktime':'video/mp4';
 function contract(){return require(path.join(payload,'contract.cjs'));}
 async function checkRuntime(){
  try{
   const data=await fs.readFile(path.join(payload,'manifest.json'));
   if(bufferSha(data)!==manifestDigest)throw Error();
   const m=JSON.parse(data);
   await Promise.all(m.files.map(async item=>{
    const file=path.join(payload,item.path);
    if((await ordinaryFile(file)).size!==item.bytes||await hashFile(file)!==item.sha256)throw Error();
   }));
   if(await hashFile(worker)!==workerDigest)throw Error();
   contract();
  }catch{return {ready:false,message:'文献构图资源校验失败，请恢复 layout-v4 后重试。'};}
  try{
   require.resolve('@remotion/renderer');
   await Promise.all([fs.access(browser,1),run(probe,['-version'],{windowsHide:true,timeout:5000,maxBuffer:64*1024})]);
  }catch{return {ready:false,message:'文献渲染需要本机 Chrome、Remotion 和 FFprobe；请检查后重试。'};}
  return {ready:true,message:'文献渲染环境已就绪'};
 }

 async function asset(leaf){
  if(!mediaLeaf.test(leaf))throw error(404,'素材不存在，请重新导入。');
  const file=path.join(media,leaf);
  try{
   const metadata=await readJson(file+'.json',16384);
   const stat=await ordinaryFile(file);
   if(!metadata&&stat.isFile())throw error(404,'素材不存在，请重新导入。');
   if(metadata.path!==leaf||metadata.bytes!==stat.size)throw Error('素材记录不完整');
   return {...metadata,url:mediaUrl(leaf)};
  }catch(e){if(e.status)throw e;if(missing(e))throw error(404,'素材不存在，请重新导入。');throw error(400,'素材身份校验失败，请重新导入。');}
 }
 async function upload(req){
  let name;
  try{name=decodeURIComponent(String(req.headers['x-file-name']??''));}catch{throw error(400,'文件名格式无效');}
  if(!name||name.length>1000||/[\x00-\x1f\x7f/\\]/.test(name))throw error(400,'文件名格式无效');
  const ext=path.extname(name).slice(1).toLowerCase();
  if(!Object.hasOwn(mimeTypes,ext))throw error(400,'请选择 PDF、PNG、JPG 或 WebP 文件');
  const limit=(ext==='pdf'?50:30)*MiB;
  if(Number(req.headers['content-length'])>limit)throw error(413,ext==='pdf'?'文献PDF上限50MiB':'文献图片上限30MiB');
  const data=await body(req,limit);
  if(!data.length)throw error(400,'文件为空');
  const digest=bufferSha(data),leaf=digest+'.'+ext,target=path.join(media,leaf);
  const tmp=path.join(media,'.upload-'+randomUUID()+'.'+ext);
  let details;
  try{
   if(ext==='pdf')details=await inspectPdf(data,true);
   await fs.writeFile(tmp,data,{mode:0o600,flag:'wx'});
   if(ext==='svg'){try{details=inspectLiteratureSvg(data);}catch{throw error(400,'请选择独立的静态 SVG 图片。');}}else if(ext!=='pdf'){
    const type=imageType(data);
    if(type.ext!=='.'+(ext==='jpeg'?'jpg':ext))throw error(400,'文献素材内容与格式不一致');
    details=await inspectImage(tmp,type,true);
   }
   if(!adoptableDimensions(details.width,details.height))throw error(400,'文献素材尺寸过大或无效');
   if(await hashFile(tmp)!==digest)throw error(500,'素材副本SHA核验失败，原件未改动');
   try{await fs.link(tmp,target);}catch(e){if(e.code!=='EEXIST')throw e;}
   if(await hashFile(target)!==digest)throw error(409,'已存素材校验不一致，原资料保留。');
   const metadata={id:digest,path:leaf,name,mime:mimeTypes[ext],bytes:data.length,width:details.width,height:details.height,pageCount:details.pageCount};
   await atomicJson(target+'.json',metadata);
   return {...metadata,url:mediaUrl(leaf)};
  }finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
 }
 async function checkDocument(doc){
  const invalid=()=>error(400,'文献工程不完整或素材不属于当前工作台，请重新导入后重试。');
  if(!keys(doc,['id','project','source','updatedAt'])||typeof doc.id!=='string'||!idPattern.test(doc.id)||!Number.isFinite(doc.updatedAt)||doc.updatedAt<0||doc.updatedAt>Number.MAX_SAFE_INTEGER)throw invalid();
  const {source}=doc;
  if(!keys(source,['id','kind','pageCount','files'])||typeof source.id!=='string'||!idPattern.test(source.id)||!['pdf','image','image-set','mixed'].includes(source.kind)||!Number.isSafeInteger(source.pageCount)||source.pageCount<1||!Array.isArray(source.files))throw invalid();
  if(source.kind==='mixed'?source.files.length<2:source.kind==='image-set'?source.files.length!==source.pageCount:source.files.length!==1||(source.kind==='image'&&source.pageCount!==1))throw invalid();
  if(!Array.isArray(doc.project?.shots)||doc.project.shots.length>3000||typeof doc.project.name!=='string'||/\0/.test(doc.project.name)||Buffer.byteLength(doc.project.name)>480)throw invalid();
  if(doc.project.assetId!==source.id||doc.project.sourceKind!==source.kind)throw invalid();
  let total=0,aggregatePages=0;
  for(const f of source.files){
   if(!keys(f,['name','path','width','height'])||typeof f.path!=='string'||!mediaLeaf.test(f.path)||typeof f.name!=='string'||f.name.includes('\0')||Buffer.byteLength(f.name)>1000||!adoptableDimensions(f.width,f.height)||(source.kind!=='mixed'&&f.path.endsWith('.pdf')!==(source.kind==='pdf')))throw invalid();
   const stored=await asset(f.path);
   if(source.kind==='pdf'&&source.pageCount!==stored.pageCount)throw invalid();
   if(Math.abs(stored.width-f.width)>.01||Math.abs(stored.height-f.height)>.01)throw invalid();
   total+=stored.bytes;aggregatePages+=stored.pageCount??1;
  }
  if(aggregatePages!==source.pageCount)throw invalid();
  try{
   resolveLiteratureOutput(doc.project);
   const {outputQuality,...renderProject}=doc.project;
   contract().normalizeEditorProject(renderProject,{pageCount:source.pageCount,assetIds:[source.id],sourceKind:source.kind});
  }catch(e){throw error(400,e.message);}
  return total;
 }
 async function readState(){
  try{
   const value=await readJson(stateFile,8*MiB);
   if(value!==null&&(!keys(value,['version','draft','projects'])||value.version!==1||!Object.hasOwn(value,'draft')||!Array.isArray(value.projects)))throw Error('Invalid state');
   return value;
  }catch{throw error(500,'文献工程读取失败，原记录保留。');}
 }
 async function storeState(state){
  if(!keys(state,['version','draft','projects'])||state.version!==1||!Object.hasOwn(state,'draft')||!Array.isArray(state.projects)||state.projects.length>100)throw error(400,'文献草稿或工程列表无效。');
  if(state.draft!==null)await checkDocument(state.draft);
  const ids=new Set();
  for(const doc of state.projects){await checkDocument(doc);if(ids.has(doc.id))throw error(400,'工程标识重复。');ids.add(doc.id);}
  await atomicJson(stateFile,state);
 }

 async function runningLock(){
  function alive(pid){if(!Number.isSafeInteger(pid)||pid<=0)return false;try{process.kill(pid,0);return true;}catch(e){return e.code!=='ESRCH';}}
  for(let attempt=0;attempt<2;attempt++){
   try{
    const handle=await fs.open(lockPath,'wx',0o600),identity=await handle.stat();
    try{await handle.writeFile(String(process.pid));}finally{await handle.close();}
    return async()=>{const s=await fs.lstat(lockPath);if(s.dev===identity.dev&&s.ino===identity.ino)await fs.unlink(lockPath);};
   }catch(e){
    if(e.code!=='EEXIST')throw e;
    const s=await ordinaryFile(lockPath);
    const pid=Number(await fs.readFile(lockPath,'utf8'));
    if(alive(pid)||Date.now()-s.mtimeMs<10000)break;
    const again=await ordinaryFile(lockPath);
    if(s.dev!==again.dev||s.ino!==again.ino)break;
    await fs.unlink(lockPath);
   }
  }
  throw error(409,'另一实例正在导出文献，请等待完成。');
 }
 async function remember(result){remembered=result;await atomicJson(lastFile,result);}
 async function last(){
  if(remembered)return remembered;
  try{return await readJson(lastFile,16384,idle);}catch{throw error(500,'上次结果记录损坏，原文件保留。');}
 }
 async function outputResult(value){
  if(value.state!=='complete')return value;
  if(!resultLeaf.test(value.path??''))throw error(500,'生成结果身份无效，原记录保留。');
  const file=path.join(renders,value.path);
  try{await ordinaryFile(file);}catch(e){
   if(missing(e))return status('failed','上次成片已不在原位置，请重新导出。');
   throw error(500,'生成结果不是普通文件，原记录保留。');
  }
  const url=prefix+'/render/'+value.path+'/file';
  return {...value,url:url+'?inline=1',downloadUrl:url};
 }
 async function workerStatus(job){try{return await readJson(path.join(job.dir,'status.json'),16384);}catch{return null;}}
 async function poll(){
  const job=current;
  if(job){
   const data=await workerStatus(job);
   if(job===current)return job.cancelled?status('running','正在取消',0):status('running',data?.stage||'正在准备文献渲染',Math.max(0,Math.min(99,data?.progress??0)));
  }
  const lastValue=await last();
  if(lastValue.state==='running')return status('failed','上次渲染被中断，请重新导出。');
  return outputResult(lastValue);
 }
 function signal(job,code){if(job.child?.pid)try{process.kill(process.platform==='win32'?job.child.pid:-job.child.pid,code);}catch(e){if(e.code!=='ESRCH')throw e;}}
 async function finalize(job,code){
  const data=await workerStatus(job);
  let preserve=false,result;
  try{
   if(job.timedOut)result=status('failed','渲染超过6小时，已停止，请缩短工程后重试。');
   else if(job.cancelled)result=status('cancelled','已取消，工程保留，可重新导出。');
   else if(code===0&&data?.state==='complete'){
    preserve=true;
    const src=path.join(job.dir,'result.'+job.ext),leaf=job.id+'.'+job.ext,output=path.join(renders,leaf);
    const stat=await ordinaryFile(src);
    if(stat.size<32)throw Error('生成视频不完整，请重试。');
    const sha256=await hashFile(src);
    await fs.link(src,output);
    if(await hashFile(output)!==sha256)throw Error('生成视频读回不符，已保留现场。');
    result={...status('complete','视频已生成',100),path:leaf,filename:job.filename,frames:data.frames,transparent:data.transparent,width:data.width,height:data.height,quality:data.quality,bytes:stat.size,sha256};
    try{
     result.savedPath=await publishLiteratureDestination(output,job.destination,hashFile,sha256);
     result.stage='视频已保存到所选位置';
    }catch{result.saveError='写入所选位置失败，已保留成片，请使用「保存视频」重试。';}
    await atomicJson(output+'.json',result);
    preserve=false;
   }else{
    signal(job,'SIGKILL');
    result=status('failed',data?.state==='failed'?data.stage:'渲染进程意外退出，请检查运行环境后重试。');
   }
  }catch(e){result={...status('failed',preserve?'成片发布失败，已保留任务副本。':'渲染任务异常，请重试。'),...(preserve?{recoveryPath:job.id}:{})};console.error(e);}
  if(!preserve)try{await fs.rm(job.dir,{recursive:true,force:true});}catch{result.cleanupError='清理文献任务失败，任务副本保留。';}
  try{await remember(result);}catch{remembered={...result,recordError:'保存最近导出记录失败，当前结果保留。'};}
  clearTimeout(job.timeout);
  await job.unlock().catch(()=>{});
  current=undefined;
  return result;
 }
 const exportFilename=(name,ext)=>(name.replace(/[\x00-\x1f\x7f/\\]/g,' ').trim()||'文献动效')+'.'+ext;
 async function pickDestination(input){
  if(!['en','zh-CN','ja','de','fr','es'].includes(input.locale)||!['mov','mp4'].includes(input.extension)||typeof input.name!=='string'||Buffer.byteLength(input.name)>480)throw error(400,'文献导出请求无效。');
  if(closing||preparing||current||choosing)throw error(409,'已有文献正在导出，请取消或等待完成。');
  choosing=true;
  const controller=new AbortController();
  pickerAbort=controller;
  selectedDestination=undefined;
  try{
   const selected=await chooseDestination(exportFilename(input.name,input.extension),input.locale,controller.signal);
   if(!selected||closing)return null;
   const destination=await inspectLiteratureDestination(selected,input.extension);
   const token=randomUUID();
   selectedDestination={destination,token,extension:input.extension,expires:Date.now()+10*60000};
   return token;
  }catch(e){throw error(400,e.message||'未能打开系统保存对话框，请重试。');}
  finally{pickerAbort=undefined;choosing=false;}
 }
 async function start(doc,token){
  if(closing||preparing||current)throw error(409,'已有文献正在导出，请取消或等待完成。');
  preparing=true;
  let unlock,dir;
  try{
   const destination=selectedDestination;
   const ext=doc?.project?.background==='transparent'?'mov':'mp4';
   if(!destination||token!==destination.token||destination.extension!==ext||destination.expires<Date.now())throw error(400,'请先选择视频保存路径，再开始导出。');
   selectedDestination=undefined;
   const total=await checkDocument(doc);
   if(!doc.project.pages.length)throw error(400,'请至少选择一页后导出。');
   if(total>3*1024**3)throw error(413,'图片序列总量超过3GB，请减少后重试。');
   const frames=contract().getEditorDuration(doc.project);
   if(!Number.isSafeInteger(frames)||frames<1||frames>18000)throw error(400,'文献视频最长5分钟，请减少页数或聚焦时长。');
   const check=await checkRuntime();
   if(!check.ready)throw error(503,check.message);
   unlock=await runningLock();
   const disk=await fs.statfs(tasks);
   if(disk.bavail*disk.bsize<4*1024**3)throw error(507,'文献渲染至少需要4GB可用空间，请释放后重试。');
   const id=randomUUID();
   dir=path.join(tasks,id);await fs.mkdir(dir,{mode:0o700});
   for(const [i,f] of doc.source.files.entries()){
    const file=path.join(media,f.path),copy=path.join(dir,'input-'+i+path.extname(f.path));
    if(await hashFile(file)!==f.path.slice(0,64))throw error(409,'素材内容改变，请重新导入。');
    await fs.copyFile(file,copy);
   }
   await atomicJson(path.join(dir,'settings.json'),{document:doc,runtime:root,payload,browser,probe});
   if(closing)throw error(409,'本地工作台正在关闭。');
   await remember(status('running','正在准备文献渲染'));
   const filename=path.basename(destination.destination.file);
   const job={id,dir,ext,filename,destination:destination.destination,unlock,cancelled:false};
   job.child=spawn(process.execPath,[worker,dir],{cwd:dir,stdio:'ignore',windowsHide:true,detached:process.platform!=='win32'});
   job.child.on('error',()=>{});
   job.done=new Promise(resolve=>{job.child.once('close',code=>resolve(finalize(job,code)));});
   job.timeout=setTimeout(()=>{job.timedOut=true;signal(job,'SIGKILL');},6*3600000);
   job.timeout.unref();
   current=job;
   return status('running','正在准备文献渲染');
  }catch(e){if(dir)await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});await unlock?.().catch(()=>{});throw e;}
  finally{preparing=false;}
 }
 async function cancel(){
  const job=current;
  if(job){
   job.cancelled=true;signal(job,'SIGTERM');
   const timer=setTimeout(()=>signal(job,'SIGKILL'),2000);
   let deadline;
   try{await Promise.race([job.done,new Promise((_,reject)=>{deadline=setTimeout(()=>reject(error(409,'文献任务仍在清理，请稍候重试。')),10000);})]);}finally{clearTimeout(timer);clearTimeout(deadline);}
  }
  return poll();
 }
 async function render(input){
  const fields=input?.action==='start'?['action','document','destination']:input?.action==='choose-destination'?['action','extension','name','locale']:['action'];
  if(!keys(input,fields))throw error(400,'文献导出请求无效。');
  switch(input.action){
   case 'status':return checkRuntime();
   case 'poll':return poll();
   case 'choose-destination':return pickDestination(input);
   case 'start':return start(input.document,input.destination);
   case 'cancel':return cancel();
   case 'reveal':{
    const result=await poll();
    if(result.state!=='complete')throw error(409,result.stage);
    const file=path.join(renders,result.path);
    if(await hashFile(file)!==result.sha256)throw error(409,'成片内容改变，请重新导出。');
    if(!['darwin','win32'].includes(process.platform))throw error(501,'当前系统不支持显示文件位置，请使用下载。');
    const chosen=result.savedPath&&await hashFile(result.savedPath).then(sha=>sha===result.sha256,()=>false);
    const target=chosen?result.savedPath:file;
    if(process.platform==='win32'){const explorer=path.win32.join(process.env.SystemRoot||'C:\\Windows','explorer.exe');await new Promise((resolve,reject)=>{const child=spawn(explorer,['/select,',target],{stdio:'ignore',windowsHide:true});child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});});}
    else await run('/usr/bin/open',['-R',target],{timeout:10000});
    return null;
   }
   default:throw error(400,'未知文献导出操作。');
  }
 }
 return {
  async route(req,res,url){
   await dirs();
   if(req.method==='GET'&&url.pathname===prefix+'/updates')return json(res,200,await checkUpdates(url.searchParams.get('force')==='1'));
   const parts=url.pathname.slice(prefix.length+1).split('/'),method=req.method;
   if(parts.length===1&&parts[0]==='state'){
    if(method==='GET'){await queue.catch(()=>{});return json(res,200,await readState());}
    if(method==='PUT'){
     const value=await parsed(req,8*MiB);
     const write=queue.catch(()=>{}).then(async()=>{
      await readState();
      await storeState(value);
     });
     queue=write;await write;res.writeHead(204).end();return;
    }
   }
   if(parts[0]==='assets'){
    if(method==='POST'&&parts.length===1)return json(res,201,await upload(req));
    if(['GET','HEAD'].includes(method)&&(parts.length===2||(parts.length===3&&parts[2]==='meta'))){
     const metadata=await asset(parts[1]);
     if(parts.length===3)return json(res,200,metadata);
     if(metadata.mime==='image/svg+xml')res.setHeader('Content-Security-Policy',"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:");
     return sendFile(req,res,path.join(media,metadata.path),metadata.mime,metadata.name);
    }
   }
   if(parts[0]==='render'){
    if(method==='POST'&&parts.length===1)return json(res,200,await render(await parsed(req,8*MiB)));
    if(['GET','HEAD'].includes(method)&&parts.length===3&&parts[2]==='file'&&resultLeaf.test(parts[1])){
     const file=path.join(renders,parts[1]);
     const metadata=await readJson(file+'.json',16384);
     if(!metadata||metadata.path!==parts[1])throw error(404,'成片不存在，请重新导出。');
     try{await ordinaryFile(file);}catch(e){if(missing(e))throw error(404,'上次成片已不在原位置，请重新导出。');throw e;}
     return sendFile(req,res,file,exportType(parts[1]),metadata.filename,url.searchParams.get('inline')!=='1');
    }
   }
   throw error(404,'未找到此接口');
  },
  async close(){closing=true;pickerAbort?.abort();if(current)await cancel().catch(()=>{});await queue.catch(()=>{});}
 };
}
