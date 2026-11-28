/** @jsxRuntime automatic @jsxImportSource react */
import {useContext, useMemo, useId} from 'react';
import {AbsoluteFill, Img, useCurrentFrame, useVideoConfig} from 'remotion';
import {ReferenceReveal} from '../ReferenceReveal';
import {defaultRevealProps} from '../ReferenceReveal/motion';
import {PdfPreloader} from '../PdfShowcase/PdfPreloader';
import {PdfPage} from '../PdfShowcase/PdfPage';
import {PdfRuntimeContext, resolvePdfAsset} from '../PdfShowcase/pdf-runtime';
import {getPreset} from './catalog';
import {selectedPages} from './shared';
import {canvasSpotSvg,visibleSpotPage,type Spot} from './spotlight-canvas';
import {getPresetTiming,samplePreset,type PresetInput} from './focus-scenarios';
import {resolveLiteratureFrame} from './viewport';
import {editorMarkRect,markSvgMarkup} from '../../../shared/literature-marks';
export {getPresetTiming,createRandomFocusCues,samplePreset} from './focus-scenarios';
export type {PresetInput,FocusCue} from './focus-scenarios';
export {getPreset, PRESETS} from './catalog';
export type LiteraturePresetProps = PresetInput & {presetId?: string; sourceKind?: 'pdf'|'image'|'image-set'|'mixed'; sourceWidth?: number; sourceHeight?: number; previewLanguage?:'en'|'zh'|'ja'|'de'|'fr'|'es'};

function Pages({props,presetId}: {props: PresetInput;presetId: string}) {
  const scope=useId(),frame=useCurrentFrame(),{fps,width,height}=useVideoConfig(),{aspectRatios}=useContext(PdfRuntimeContext);
  const scene=samplePreset(getPreset(presetId),frame/fps,props,aspectRatios),c=scene.camera;
  const widthSweep=Boolean(props.focusCues?.length)||!['00002370','00006144','00007092','00007809','00003381'].includes(presetId);
  const cues=props.focusCues??[],lights=scene.highlights.filter(h=>h.mark?.kind==='spotlight');
  const timing=lights.length?getPresetTiming(getPreset(presetId),props):null;
  const visibility=timing?visibleSpotPage(cues,timing.windows,frame/fps,Math.round(timing.exitStart*fps)/fps,(timing.outputFrames-1)/fps):[];
  return <><div data-preset-phase={scene.phaseLabel} style={{position:'absolute',inset:0,transformOrigin:'0 0',
    transform:`translate(${width/2}px,${height/2}px) scale(${c.scale}) translate(${-c.centerX}px,${-c.centerY}px)`}}>
    {scene.pages.map(page=><div key={page.page} data-reveal-page={page.page} data-depth={page.depth} style={{
      position:'absolute',left:page.x,top:page.y,width:page.width,height:page.height,
      transform:`rotate(${page.rotation}deg)`,transformOrigin:'50% 50%',zIndex:page.zIndex,
      boxShadow:`0 5px ${page.shadow}px rgba(0,0,0,.20)`,
    }}>
      <div style={{width:1100,transformOrigin:'0 0',transform:`scale(${page.width/1100})`}}>
        {props.sourceKind==='mixed'&&props.pdfPages?.[page.page]?<PdfPreloader src={props.pageSources![page.page]} pages={[props.pdfPages[page.page]]}><PdfPage src={props.pageSources![page.page]} pageNumber={props.pdfPages[page.page]} width={1100} renderScale={2}/></PdfPreloader>:props.sourceKind!=='pdf'&&props.sourceKind!==undefined ? <Img src={resolvePdfAsset(props.pageSources?.[page.page]??props.src??'')} style={{display:'block',width:'100%',height:page.height*1100/page.width,objectFit:'contain'}}/> : <PdfPage src={props.src ?? '/demo.pdf'} pageNumber={page.page} width={1100} renderScale={2}/>}
      </div>
      {(() => {const layers=scene.highlights.filter(h=>h.page===page.page&&h.progress>0&&h.mark&&!['highlight','underline','spotlight'].includes(h.mark.kind)).map(h=>({rect:h.rect,mark:h.mark!,progress:h.progress})); return layers.length?<div data-page-overlays={page.page} dangerouslySetInnerHTML={{__html:markSvgMarkup(layers,page.width/page.height,scope+"p"+page.page+"_")}} style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}/>:null;})()}
      {scene.highlights.filter(h=>h.page===page.page&&h.progress>0&&(!h.mark||['highlight','underline'].includes(h.mark.kind))).map(h=>{
        const rect=h.mark?editorMarkRect(h.rect,h.mark):h.rect;
        return <div key={h.id} data-reveal-highlight={h.page} data-reveal-mark={h.mark?.kind??'highlight'} data-progress={h.progress} style={{
          position:'absolute',left:`${rect.x*100}%`,top:`${rect.y*100}%`,width:`${rect.width*(widthSweep?h.progress:1)*100}%`,height:`${rect.height*100}%`,
          background:h.mark?.color??'#ffe14c',opacity:h.opacity,mixBlendMode:h.mark?.kind==='underline'?undefined:'multiply',
          clipPath:widthSweep?undefined:`inset(0 ${(1-h.progress)*100}% 0 0)`,pointerEvents:'none',
        }}/>;
      })}
    </div>)}
  </div>{visibility.map(({page,opacity})=>{
   const p=scene.pages.find(s=>s.page===page);if(!p||opacity<=0)return null;
   const items=lights.filter(s=>s.page===page&&s.progress>0).map(s=>({rect:s.rect,mark:s.mark,progress:s.progress})) as Spot[];if(!items.length)return null;
   const pose={x:width/2+(p.x-c.centerX)*c.scale,y:height/2+(p.y-c.centerY)*c.scale,width:p.width*c.scale,height:p.height*c.scale,rotation:p.rotation};
   return <div key={page} data-canvas-spotlight={page} style={{position:'absolute',inset:0,pointerEvents:'none'}} dangerouslySetInnerHTML={{__html:canvasSpotSvg(width,height,pose,items.map((s,i)=>i?s:{...s,progress:1}),opacity*items[0].progress,scope+'p'+page)}}/>;
  })}</>;
}
function NewPreset(props: LiteraturePresetProps) {
  const frame=useCurrentFrame(),preset=getPreset(props.presetId);
  const pages=useMemo(()=>selectedPages(props,preset.defaultPages),[props.pages,preset.defaultPages]);
  const src=props.src ?? '/demo.pdf',input={...defaultRevealProps,...props,src,pages};
  const scene=<Pages props={input} presetId={preset.id}/>;
  return <AbsoluteFill data-reveal-frame={frame} data-preset-id={preset.id} style={{overflow:'hidden',backgroundColor:input.background==='transparent'?'transparent':input.background==='light'?'#e9e9e5':'#1a1c20'}}>
    {props.sourceKind==='image'||props.sourceKind==='image-set'||props.sourceKind==='mixed'
      ? <PdfRuntimeContext.Provider value={{numPages:pages.length,aspectRatios:props.aspectRatios??{1:(props.sourceWidth||1)/(props.sourceHeight||1)}}}>{scene}</PdfRuntimeContext.Provider>
      : <PdfPreloader src={src} pages={pages} language={props.previewLanguage}>{scene}</PdfPreloader>}
  </AbsoluteFill>;
}
export function LiteraturePreset(props: LiteraturePresetProps) {
  return resolveLiteratureFrame(props).aspectRatio==='16:9' && props.sourceKind!=='image' && (!props.presetId || props.presetId==='00002370') && props.focusCues===undefined ? <ReferenceReveal {...props}/> : <NewPreset {...props}/>;
}
