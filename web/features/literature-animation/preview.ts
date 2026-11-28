// 文献预览叶子：仅在本模块容器挂载React Player，运动/绘制仍调用源LiteraturePreset。
import {createElement, createRef} from 'react';
import {createRoot} from 'react-dom/client';
import {Player, type PlayerRef} from '@remotion/player';
import {resolveLiteratureFrame} from './core/shared/frame.mjs';
import {LiteraturePreset, type LiteraturePresetProps} from './core/src/templates/LiteraturePresets';
import {pageRenderWidth} from './selection-viewport';
import type {LiteratureSession} from './source';
import {tr,type Language} from './workstation-language';

export function mountLiteraturePreview(container:HTMLElement, callbacks:{frame:(frame:number)=>void;playing:(value:boolean)=>void},loop=false) {
 const root=createRoot(container),ref=createRef<PlayerRef>();
 let alive=true,detach=()=>{},pendingFrame=0,maxFrame=0,playRequested=false,playing=false;
 let parameters:{props:LiteraturePresetProps;duration:number;identity:string;language:Language;source?:LiteratureSession}|undefined;
 let controller:AbortController|undefined,qualityTimer:ReturnType<typeof setTimeout>|undefined;
 const textures=new Map<number,{width:number;url:string}>();
 const retiredUrls=new Set<string>();
 let releaseFrame=0;
 function releaseAfterCommit(){
  if(!retiredUrls.size)return;
  cancelAnimationFrame(releaseFrame);
  // React may still paint the previous scene while it commits the new page sources.
  releaseFrame=requestAnimationFrame(()=>{releaseFrame=requestAnimationFrame(()=>{
   const visible=new Set(Array.from(container.querySelectorAll('img'),img=>img.src));
   for(const url of retiredUrls)if(!visible.has(url)){URL.revokeObjectURL(url);retiredUrls.delete(url);}
  });});
 }

 function render(props:LiteraturePresetProps,duration:number,identity:string,language:Language){
  const {width,height}=resolveLiteratureFrame(props);
  root.render(createElement(Player,{key:identity,ref:attach,component:LiteraturePreset,inputProps:{...props,previewLanguage:language},durationInFrames:duration,initialFrame:pendingFrame,compositionWidth:width,compositionHeight:height,fps:60,loop,style:{width:'100%',height:'100%'},controls:false,clickToPlay:false,spaceKeyToPlayOrPause:false,errorFallback:({error}:{error:Error})=>createElement('div',{role:'alert'},language!=='zh'?tr('Preview failed to load. Import the document again and retry.'):`预览加载失败：${error.message}`)}));
 }
 function commit(){
  if(!alive||!parameters)return;
  const {props,duration,identity,language,source}=parameters,pages=props.pages??[];
  const rasterized=source&&['pdf','mixed'].includes(source.source.kind)&&pages.length&&pages.every(page=>textures.has(page));
  render(rasterized?{...props,sourceKind:'image-set',pageSources:Object.fromEntries(pages.map(page=>[page,textures.get(page)!.url]))}:props,duration,identity,language);
  releaseAfterCommit();
 }
 async function rasterize(){
  if(!alive||playing||controller||!parameters?.source||!['pdf','mixed'].includes(parameters.source.source.kind))return;
  const {source,props}=parameters,pages=props.pages??[],{width,height}=resolveLiteratureFrame(props);
  const cssWidth=Math.max(320,Math.min(container.clientWidth,container.clientHeight*width/height));
  const next=new AbortController();controller=next;
  // 48 MP across the selected pages; raster work is never scheduled by a playback frame.
  const budget=48*1024*1024/Math.max(1,pages.length);
  let changed=false;
  try{
   for(const page of pages){
    const ratio=source.ratios[page]||1;
    const target=Math.min(pageRenderWidth(cssWidth,ratio,window.devicePixelRatio||1),Math.max(1,Math.floor(Math.sqrt(budget*ratio))));
    const previous=textures.get(page);
    if(previous&&target<previous.width+127&&previous.width<=target*1.35)continue;
    const canvas=document.createElement('canvas');
    try{
     await source.drawPage(page,canvas,target,next.signal);
     next.signal.throwIfAborted();
     const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
     next.signal.throwIfAborted();
     if(!blob)throw Error('Preview bitmap encoding failed');
     const url=URL.createObjectURL(blob);
     textures.set(page,{width:target,url});
     if(previous)retiredUrls.add(previous.url);
     changed=true;
    }finally{canvas.width=canvas.height=0;}
   }
  }catch{
   if(!next.signal.aborted)commit();
  }finally{
   if(controller===next){
    controller=undefined;
    if(changed)commit();
    if(playRequested)ref.current?.play();
   }
  }
 }
 function scheduleRaster(){
  clearTimeout(qualityTimer);
  qualityTimer=setTimeout(()=>void rasterize(),160);
 }
 const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(scheduleRaster):undefined;
 observer?.observe(container);
 function resetTextures(){
  controller?.abort();controller=undefined;
  for(const {url} of textures.values())retiredUrls.add(url);
  textures.clear();
 }
 function attach(player:PlayerRef|null){
  detach();ref.current=player;
  if(!player||!alive)return;
  const frame=(event:{detail:{frame:number}})=>{if(alive){pendingFrame=event.detail.frame;callbacks.frame(pendingFrame);}};
  const play=()=>{if(alive){playing=true;callbacks.playing(true);}};
  const pause=()=>{if(alive){playing=false;playRequested=false;callbacks.playing(false);scheduleRaster();}};
  player.addEventListener('frameupdate',frame);player.addEventListener('play',play);player.addEventListener('pause',pause);player.addEventListener('ended',pause);
  player.seekTo(pendingFrame);
  if(playRequested&&!controller)player.play();
  detach=()=>{player.removeEventListener('frameupdate',frame);player.removeEventListener('play',play);player.removeEventListener('pause',pause);player.removeEventListener('ended',pause);};
 }
 return {
  update(props:LiteraturePresetProps,duration:number,identity:string,language:Language='en',source?:LiteratureSession){
   if(!alive)return;
   const pages=props.pages??[],sourceChanged=source!==parameters?.source;
   const selectionChanged=sourceChanged||pages.join(',')!==(parameters?.props.pages??[]).join(',');
   if(sourceChanged)resetTextures();
   else if(selectionChanged){controller?.abort();controller=undefined;for(const [page,{url}] of textures)if(!pages.includes(page)){retiredUrls.add(url);textures.delete(page);}}
   maxFrame=duration-1;pendingFrame=Math.min(pendingFrame,maxFrame);
   parameters={props,duration,identity,language,source};
   if(source&&['pdf','mixed'].includes(source.source.kind)&&!pages.every(page=>textures.has(page))){
    if(sourceChanged){root.render(null);releaseAfterCommit();}
    void rasterize();
   }else{commit();if(source)scheduleRaster();}
  },
  seek(frame:number){if(alive){pendingFrame=Math.max(0,Math.min(maxFrame,Math.round(frame)));ref.current?.pause();ref.current?.seekTo(pendingFrame);}},
  play(){if(alive){playRequested=true;if(!controller)ref.current?.play();}},
  pause(){if(alive){playRequested=false;ref.current?.pause();}},
  dispose(){if(!alive)return;alive=false;clearTimeout(qualityTimer);observer?.disconnect();resetTextures();ref.current?.pause();detach();root.unmount();ref.current=null;cancelAnimationFrame(releaseFrame);for(const url of retiredUrls)URL.revokeObjectURL(url);retiredUrls.clear();},
 };
}
