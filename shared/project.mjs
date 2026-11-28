export const LIMITS = Object.freeze({ maxPages: 300, maxSelectedPages: 30, maxScenes: 60, minSceneFrames: 30, maxSceneFrames: 900, maxFrames: 9000 });
export const SCENE_DURATIONS = Object.freeze({ stack: 60, focus: 90, switch: 90, fan: 120 });
const PROJECT_KEYS = ['version','name','title','subtitle','endingText','pdfAssetId','audioAssetId','audioVolume','pages','pageTitles','pageDescriptions','script','output'];

function record(input, label, keys) {
 if (!input || typeof input !== 'object' || Array.isArray(input) || ![Object.prototype,null].includes(Object.getPrototypeOf(input))) throw Error(`${label}格式无效`);
 if (keys && Object.keys(input).some(key=>!keys.includes(key))) throw Error(`${label}包含不支持的字段`);
 return input;
}
function integer(value,min,max,label) {
 if (typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max) throw Error(`${label}须为 ${min}–${max} 之间的整数`);
 return value;
}
function text(value,fallback,max,label) {
 if(value==null)return fallback;
 if(typeof value!=='string'||Array.from(value).length>max||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value))throw Error(`${label}过长或格式无效`);
 return value.replace(/\r\n?/g,'\n');
}
function assetId(value,label) {
 if(typeof value!=='string'||!value.match(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/))throw Error(`${label}编号无效`);
 return value;
}
function pageNumber(value,pageCount,label='页码') {return integer(value,1,pageCount,label);}
function pageLabels(input,pageCount,max,label){
 const source=record(input??{},label);const entries=Object.entries(source);
 if(entries.length>pageCount)throw Error(`${label}数量超出 PDF 页数`);
 return Object.fromEntries(entries.map(([key,value])=>{
  if(!/^[1-9]\d*$/.test(key))throw Error(`${label}页码无效`);
  pageNumber(Number(key),pageCount,`${label}页码`);return [key,text(value,'',max,label)];
 }));
}

export function resolveScript({script,highlights,pages}={}) {
 if(script?.length){
  if(!Array.isArray(script)||script.length>LIMITS.maxScenes)throw Error('分镜数量无效');
  return script.map(item=>{
   record(item,'分镜');
   if(!Object.hasOwn(SCENE_DURATIONS,item.type))throw Error('分镜类型无效');
   const duration=integer(item.duration??SCENE_DURATIONS[item.type],30,900,'分镜帧数');
   return item.type==='stack'?{type:'stack',duration}:{type:item.type,page:integer(item.page,1,300,'分镜页码'),duration,...(item.title!==undefined?{title:text(item.title,'',120,'分镜标题')}:{})};
  });
 }
 const selected=highlights?.length?highlights:(pages??[]).slice(0,3);
 if(!selected.length)return [{type:'stack',duration:120}];
 return [{type:'stack',duration:60},...selected.map((page,index)=>({type:index===0?'focus':'switch',page:integer(page,1,300,'页码'),duration:120})),{type:'stack',duration:60}];
}

export function getDuration(project) {
 const frames=resolveScript(project).reduce((sum,item)=>sum+item.duration,0);
 if(frames>LIMITS.maxFrames)throw Error('视频总时长最多 5 分钟');
 return frames;
}

export function createDefaultProject(pageCount,pdfAssetId) {
 integer(pageCount,1,LIMITS.maxPages,'PDF 页数');
 const pages=Array.from({length:Math.min(5,pageCount)},(_,index)=>index+1);
 return normalizeProject({version:1,name:'未命名 PDF 展示',title:'让文档成为故事',subtitle:'用动态画面，呈现每一页的重点',endingText:'感谢观看',pdfAssetId,audioAssetId:null,audioVolume:.5,pages,pageTitles:Object.fromEntries(pages.map(page=>[String(page),`第 ${page} 页`])),pageDescriptions:{},script:resolveScript({highlights:pages}).map((scene,index)=>({...scene,id:`scene-${index+1}`})),output:{resolution:1080,fps:30,codec:'h264',crf:20}},{pageCount});
}

export function normalizeProject(input,{pageCount,assetIds}={}) {
 integer(pageCount,1,LIMITS.maxPages,'PDF 页数');record(input,'项目',PROJECT_KEYS);
 if(input.version!==undefined&&input.version!==1)throw Error('项目版本不支持');
 const pdfAssetId=assetId(input.pdfAssetId,'PDF 素材');
 const audioAssetId=input.audioAssetId==null?null:assetId(input.audioAssetId,'音频素材');
 if(assetIds!==undefined){
  if(!Array.isArray(assetIds)&&!(assetIds instanceof Set))throw Error('素材列表格式无效');
  const known=new Set(assetIds);if(!known.has(pdfAssetId)||(audioAssetId&&!known.has(audioAssetId)))throw Error('项目引用的本地素材不存在');
 }
 const volume=input.audioVolume??.5;if(typeof volume!=='number'||!Number.isFinite(volume)||volume<0||volume>1)throw Error('音量须在 0–1 之间');
 if(!Array.isArray(input.pages)||!input.pages.length||input.pages.length>LIMITS.maxSelectedPages)throw Error('请选择 1–30 页 PDF');
 const pages=input.pages.map(page=>pageNumber(page,pageCount));if(new Set(pages).size!==pages.length)throw Error('选中页码重复');
 if(!Array.isArray(input.script)||!input.script.length||input.script.length>LIMITS.maxScenes)throw Error('分镜数量须为 1–60 段');
 const sceneIds=new Set();
 const script=input.script.map((scene,index)=>{
  record(scene,'分镜',['id','type','page','duration','title']);
  if(!Object.hasOwn(SCENE_DURATIONS,scene.type))throw Error('分镜类型无效');
  const id=assetId(scene.id??`scene-${index+1}`,'分镜');if(sceneIds.has(id))throw Error('分镜编号重复');sceneIds.add(id);
  const duration=integer(scene.duration??SCENE_DURATIONS[scene.type],LIMITS.minSceneFrames,LIMITS.maxSceneFrames,'分镜帧数');
  if(scene.type==='stack'){
   if(scene.page!==undefined||scene.title!==undefined)throw Error('卡片堆叠分镜不使用单页页码或标题');
   return {id,type:'stack',duration};
  }
  const page=pageNumber(scene.page,pageCount,'分镜页码');if(!pages.includes(page))throw Error('分镜页码必须在选中页面中');
  return {id,type:scene.type,page,duration,...(scene.title!==undefined?{title:text(scene.title,'',120,'分镜标题')}:{})};
 });
 getDuration({script});
 const output=record(input.output??{},'输出设置',['resolution','fps','codec','crf']);
 const resolution=output.resolution??1080,fps=output.fps??30,codec=output.codec??'h264',crf=output.crf??20;
 if(![720,1080].includes(resolution)||fps!==30||codec!=='h264'||![18,20,23].includes(crf))throw Error('输出设置无效');
 return {version:1,name:text(input.name,'未命名 PDF 展示',120,'项目名称'),title:text(input.title,'',160,'主标题'),subtitle:text(input.subtitle,'',240,'副标题'),endingText:text(input.endingText,'感谢观看',80,'结尾文字'),pdfAssetId,audioAssetId,audioVolume:volume,pages,pageTitles:pageLabels(input.pageTitles,pageCount,120,'页面标题'),pageDescriptions:pageLabels(input.pageDescriptions,pageCount,1500,'页面描述'),script,output:{resolution,fps,codec,crf}};
}

function localAssetURL(value,label){
 if(typeof value!=='string'||!value||value.length>2000||value.startsWith('//')||/[\u0000-\u0020\\]/u.test(value))throw Error(`${label}地址无效`);
 let url;try{url=new URL(value,'http://127.0.0.1');}catch{throw Error(`${label}地址无效`);}
 if(!['http:','https:'].includes(url.protocol)||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.username||url.password||url.hash||(!value.startsWith('/')&&!/^https?:\/\//.test(value)))throw Error(`${label}须使用本地素材地址`);
 return value;
}

export function buildCompositionProps(project,{pdfUrl,audioUrl}={}) {
 const props={src:localAssetURL(pdfUrl,'PDF'),title:project.title,subtitle:project.subtitle,endingText:project.endingText,pages:[...project.pages],pageTitles:{...project.pageTitles},pageDescriptions:{...project.pageDescriptions},script:resolveScript(project),audioVolume:project.audioVolume};
 if(project.audioAssetId){if(!audioUrl)throw Error('音频素材地址缺失');props.audioSrc=localAssetURL(audioUrl,'音频');}
 return props;
}
