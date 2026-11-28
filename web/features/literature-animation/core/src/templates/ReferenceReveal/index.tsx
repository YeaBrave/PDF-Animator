/** @jsxRuntime automatic @jsxImportSource react */
import {useContext, useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {PdfPreloader} from '../PdfShowcase/PdfPreloader';
import {PdfPage} from '../PdfShowcase/PdfPage';
import {PdfRuntimeContext} from '../PdfShowcase/pdf-runtime';
import {defaultRevealProps, getScene, selectedPages, toSceneFrame, type RevealProps} from './motion';

export {defaultRevealProps, getScene, DURATION} from './motion';
export type {RevealProps} from './motion';

function PageScene({props}: {props: RevealProps}) {
  const frame = toSceneFrame(useCurrentFrame(), useVideoConfig().fps), {aspectRatios} = useContext(PdfRuntimeContext);
  const scene = getScene(frame, props, aspectRatios), camera = scene.camera;
  return <div style={{position: 'absolute', inset: 0, transformOrigin: '0 0',
    transform: `translate(960px, 540px) scale(${camera.scale}) translate(${-camera.centerX}px, ${-camera.centerY}px)`}}>
    {scene.pages.map(page => <div key={page.page} data-reveal-page={page.page} data-depth={page.depth} style={{
      position: 'absolute', left: page.x, top: page.y, width: page.width, height: page.height,
      zIndex: page.zIndex, boxShadow: `0 5px ${page.shadow}px rgba(0,0,0,.20)`,
    }}>
      <div style={{width: 1100, transformOrigin: '0 0', transform: `scale(${page.width / 1100})`}}>
        <PdfPage src={props.src ?? '/sample.pdf'} pageNumber={page.page} width={1100} renderScale={2}/>
      </div>
      {scene.highlights.filter(h => h.page === page.page && h.progress > 0).map(h => <div key={h.id}
        data-reveal-highlight={h.page} data-progress={h.progress} style={{position: 'absolute',
          left: `${h.rect.x * 100}%`, top: `${h.rect.y * 100}%`, width: `${h.rect.width * 100}%`, height: `${h.rect.height * 100}%`,
          background: '#ffe14c', opacity: h.opacity, mixBlendMode: 'multiply',
          clipPath: `inset(0 ${(1 - h.progress) * 100}% 0 0)`, pointerEvents: 'none',
        }}/>) }
    </div>)}
  </div>;
}

export function ReferenceReveal(props: RevealProps) {
  const frame = useCurrentFrame(), {fps} = useVideoConfig();
  const pages = useMemo(() => selectedPages(props), [props.pages]);
  const input = {...defaultRevealProps, ...props, pages};
  return <AbsoluteFill data-reveal-frame={frame} data-scene-frame={toSceneFrame(frame, fps)} style={{overflow: 'hidden',
    backgroundColor: input.background === 'transparent' ? 'transparent' : input.background === 'light' ? '#e9e9e5' : '#1a1c20',
  }}>
    <PdfPreloader src={input.src ?? '/sample.pdf'} pages={pages}><PageScene props={input}/></PdfPreloader>
  </AbsoluteFill>;
}
