import fs from 'node:fs/promises';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {openBrowser,selectComposition,renderMedia,makeCancelSignal} from '@remotion/renderer';
const config=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
let browser;const {cancel,cancelSignal}=makeCancelSignal();let stopping=false;
const report=(progress,phase)=>process.send?.({type:'progress',progress,phase});
async function shutdown(){if(stopping)return;stopping=true;cancel();await browser?.close({silent:true}).catch(()=>{});process.exit(130);}
process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
try{
 report(1,'准备渲染资源');
 const serveUrl=await bundle({entryPoint:path.join(config.root,'src/index.ts'),rootDir:config.root,publicDir:path.join(config.task,'public'),outDir:path.join(config.task,'bundle'),enableCaching:false,onProgress:p=>report(Math.max(1,Math.min(10,p/10)),'准备渲染资源')});
 await fs.access(config.browserExecutable);
 browser=await openBrowser('chrome',{browserExecutable:config.browserExecutable,logLevel:'error'});
 report(11,'解析视频场景');
 const composition=await selectComposition({serveUrl,id:config.compositionId||'PdfShowcase',inputProps:config.props,puppeteerInstance:browser,timeoutInMilliseconds:60000,logLevel:'error'});
 if(composition.durationInFrames!==config.frames)throw Error('Composition duration does not match validated script');
 report(12,'逐帧生成视频');
 const encoding=config.transparent?{codec:'prores',proResProfile:'4444',pixelFormat:'yuva444p10le'}:{codec:'h264',crf:config.crf,pixelFormat:'yuv420p'};
 await renderMedia({composition,serveUrl,...encoding,outputLocation:path.join(config.task,'result.'+(config.transparent?'mov':'mp4')),inputProps:config.props,puppeteerInstance:browser,cancelSignal,muted:!config.props.audioSrc,scale:config.resolution/1080,concurrency:2,imageFormat:'png',timeoutInMilliseconds:60000,logLevel:'error',onProgress:({progress,stitchStage})=>report(12+progress*86,stitchStage==='muxing'?'合成音视频':'逐帧生成视频')});
 report(99,'保存视频');
}catch(e){console.error(e.stack||e.message);process.exitCode=1;}finally{await browser?.close({silent:true}).catch(()=>{});}
