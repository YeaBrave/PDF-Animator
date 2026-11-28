/** @jsxRuntime automatic @jsxImportSource react */
import {AbsoluteFill, Img, useCurrentFrame} from 'remotion';
import {PdfPreloader} from '../PdfShowcase/PdfPreloader';
import {PdfPage} from '../PdfShowcase/PdfPage';
import {resolvePdfAsset, usePdfAspectRatio} from '../PdfShowcase/pdf-runtime';
import type {LiteratureProps} from '../../../shared/literature.mjs';
import {fitPage, getHighlightState, getPageLayout, HIGHLIGHT_COLOR} from './motion';

export type {LiteratureProps} from '../../../shared/literature.mjs';
export {getPageLayout} from './motion';

function LiteraturePage({project, page}: {project: LiteratureProps; page: number}) {
  const frame = useCurrentFrame();
  const pdfRatio = usePdfAspectRatio(page, 210 / 297);
  const ratio = project.sourceKind === 'image'
    ? (project.sourceWidth || 1) / (project.sourceHeight || 1) : pdfRatio;
  const pose = getPageLayout(project, frame, page, ratio);
  // PDF canvas dimensions are fixed across animation frames, avoiding per-frame PDF rerasterization.
  const raster = fitPage(ratio, 1400, 900);
  const highlight = getHighlightState(project, frame, page);
  const rect = highlight.cue?.rect;
  return <div data-literature-page={page} data-lift={pose.liftProgress} style={{
    position: 'absolute', left: pose.x, top: pose.y, width: pose.width, height: pose.height,
    transformOrigin: '50% 100%',
    transform: `translateZ(${pose.depth}px) rotateX(${pose.rotationX}deg) rotateZ(${pose.rotation}deg)`,
  }}>
    <div style={{position: 'relative', width: raster.width, height: raster.height,
      transformOrigin: '0 0', transform: `scale(${pose.width / raster.width})`,
      boxShadow: `0 ${12 + pose.liftProgress * 16}px ${30 + pose.liftProgress * 42}px rgba(0,0,0,${.22 + pose.liftProgress * .1})`,
    }}>
      {project.sourceKind === 'image'
        ? <Img src={resolvePdfAsset(project.src)} style={{display: 'block', width: '100%', height: '100%', objectFit: 'contain'}}/>
        : <PdfPage src={project.src} pageNumber={page} width={raster.width} renderScale={2}/>}
      {rect && highlight.progress > 0 && highlight.opacity > 0 && <div data-literature-highlight={page} data-progress={highlight.progress} style={{
        position: 'absolute', left: `${rect.x * 100}%`, top: `${rect.y * 100}%`,
        width: `${rect.width * 100}%`, height: `${rect.height * 100}%`,
        background: HIGHLIGHT_COLOR, opacity: highlight.opacity,
        clipPath: `inset(0 ${(1 - highlight.progress) * 100}% 0 0)`, mixBlendMode: 'multiply',
        pointerEvents: 'none',
      }}/>} 
    </div>
  </div>;
}

// A shared 3D plane lets rear pages peel through the stack without an abrupt z-index switch.
function Pages({project}: {project: LiteratureProps}) {
  return <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d'}}>
    {[...project.pages].sort((a, b) => b - a).map(page => <LiteraturePage key={page} project={project} page={page}/>)}
  </div>;
}

export function LiteratureMotion(project: LiteratureProps) {
  return <AbsoluteFill data-literature-frame={useCurrentFrame()} style={{
    overflow: 'hidden', backgroundColor: project.background === 'transparent' ? 'transparent' : project.background === 'light' ? '#eef0f3' : '#171b24',
  }}>
    {project.sourceKind === 'image' ? <Pages project={project}/> : <PdfPreloader src={project.src} pages={project.pages}><Pages project={project}/></PdfPreloader>}
  </AbsoluteFill>;
}
