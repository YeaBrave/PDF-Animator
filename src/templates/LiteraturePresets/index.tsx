import {useContext, useMemo} from 'react';
import {AbsoluteFill, Img, useCurrentFrame, useVideoConfig} from 'remotion';
import {ReferenceReveal} from '../ReferenceReveal';
import {defaultRevealProps, type RevealProps} from '../ReferenceReveal/motion';
import {PdfPreloader} from '../PdfShowcase/PdfPreloader';
import {PdfPage} from '../PdfShowcase/PdfPage';
import {PdfRuntimeContext, resolvePdfAsset} from '../PdfShowcase/pdf-runtime';
import {getPreset} from './catalog';
import {selectedPages} from './shared';
import {samplePreset,type PresetInput} from './focus-scenarios';
export {getPresetTiming,createRandomFocusCues,samplePreset} from './focus-scenarios';
export type {PresetInput,FocusCue} from './focus-scenarios';
export {getPreset, PRESETS} from './catalog';
export type LiteraturePresetProps = PresetInput & {presetId?: string; sourceKind?: 'pdf'|'image'|'image-set'; sourceWidth?: number; sourceHeight?: number};

function Pages({props,presetId}: {props: PresetInput;presetId: string}) {
  const frame=useCurrentFrame(),{fps}=useVideoConfig(),{aspectRatios}=useContext(PdfRuntimeContext);
  const scene=samplePreset(getPreset(presetId),frame/fps,props,aspectRatios),c=scene.camera;
  const widthSweep=Boolean(props.focusCues?.length)||!['00002370','00006144','00007092','00007809','00003381'].includes(presetId);
  return <div data-preset-phase={scene.phaseLabel} style={{position:'absolute',inset:0,transformOrigin:'0 0',
    transform:`translate(960px,540px) scale(${c.scale}) translate(${-c.centerX}px,${-c.centerY}px)`}}>
    {scene.pages.map(page=><div key={page.page} data-reveal-page={page.page} data-depth={page.depth} style={{
      position:'absolute',left:page.x,top:page.y,width:page.width,height:page.height,
      transform:`rotate(${page.rotation}deg)`,transformOrigin:'50% 50%',zIndex:page.zIndex,
      boxShadow:`0 5px ${page.shadow}px rgba(0,0,0,.20)`,
    }}>
      <div style={{width:1100,transformOrigin:'0 0',transform:`scale(${page.width/1100})`}}>
        {props.sourceKind==='image'||props.sourceKind==='image-set' ? <Img src={resolvePdfAsset(props.pageSources?.[page.page]??props.src??'')} style={{display:'block',width:'100%',height:page.height*1100/page.width,objectFit:'contain'}}/> : <PdfPage src={props.src ?? '/demo.pdf'} pageNumber={page.page} width={1100} renderScale={2}/>}
      </div>
      {scene.highlights.filter(h=>h.page===page.page&&h.progress>0).map(h=><div key={h.id} data-reveal-highlight={h.page} data-progress={h.progress} style={{
        position:'absolute',left:`${h.rect.x*100}%`,top:`${h.rect.y*100}%`,width:`${h.rect.width*(widthSweep?h.progress:1)*100}%`,height:`${h.rect.height*100}%`,
        background:'#ffe14c',opacity:h.opacity,mixBlendMode:'multiply',clipPath:widthSweep?undefined:`inset(0 ${(1-h.progress)*100}% 0 0)`,pointerEvents:'none',
      }}/>) }
    </div>)}
  </div>;
}
function NewPreset(props: LiteraturePresetProps) {
  const frame=useCurrentFrame(),preset=getPreset(props.presetId);
  const pages=useMemo(()=>selectedPages(props,preset.defaultPages),[props.pages,preset.defaultPages]);
  const src=props.src ?? '/demo.pdf',input={...defaultRevealProps,...props,src,pages};
  const scene=<Pages props={input} presetId={preset.id}/>;
  return <AbsoluteFill data-reveal-frame={frame} data-preset-id={preset.id} style={{overflow:'hidden',backgroundColor:input.background==='transparent'?'transparent':input.background==='light'?'#e9e9e5':'#1a1c20'}}>
    {props.sourceKind==='image'||props.sourceKind==='image-set'
      ? <PdfRuntimeContext.Provider value={{numPages:pages.length,aspectRatios:props.aspectRatios??{1:(props.sourceWidth||1)/(props.sourceHeight||1)}}}>{scene}</PdfRuntimeContext.Provider>
      : <PdfPreloader src={src} pages={pages}>{scene}</PdfPreloader>}
  </AbsoluteFill>;
}
export function LiteraturePreset(props: LiteraturePresetProps) {
  return props.sourceKind!=='image' && (!props.presetId || props.presetId==='00002370') && props.focusCues===undefined ? <ReferenceReveal {...props}/> : <NewPreset {...props}/>;
}
