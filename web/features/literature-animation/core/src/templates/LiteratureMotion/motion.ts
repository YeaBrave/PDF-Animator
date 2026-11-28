import {LOCKED_TIMING, OPACITY, getCueEnd} from '../../../shared/literature.mjs';
import type {LiteratureProps, LiteratureCue} from '../../../shared/literature.mjs';

export const DESIGN_WIDTH = 1920;
export const DESIGN_HEIGHT = 1080;
export const HIGHLIGHT_COLOR = '#ffe14c';
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;
const smooth = (progress: number) => {const p = clamp(progress);return p * p * (3 - 2 * p);};
const settle = (progress: number) => 1 - Math.pow(1 - clamp(progress), 3);

export function fitPage(aspectRatio: number, maxWidth: number, maxHeight: number) {
  const ratio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 210 / 297;
  const width = Math.min(maxWidth, maxHeight * ratio);
  return {width, height: width / ratio};
}

export function getActiveCue(project: Pick<LiteratureProps, 'cues'>, frame: number): LiteratureCue | null {
  return project.cues.find(cue => frame >= cue.start && frame < getCueEnd(cue)) ?? null;
}

export function getHighlightState(project: Pick<LiteratureProps, 'cues' | 'opacity'>, frame: number, page: number) {
  const cue = getActiveCue(project, frame);
  if (!cue || cue.page !== page) return {cue: null, progress: 0, opacity: 0, lift: 0};
  const elapsed = frame - cue.start;
  const progress = clamp(elapsed / cue.liftDuration);
  const returning = clamp((elapsed - cue.liftDuration - cue.holdDuration) / LOCKED_TIMING.returnFrames);
  return {cue, progress, opacity: OPACITY[project.opacity] * (1 - smooth(returning)), lift: smooth(progress) * (1 - smooth(returning))};
}

/** Source-page coordinates stay proportional. At full lift rotation is zero for crop editing. */
export function getPageLayout(project: LiteratureProps, frame: number, page: number, aspectRatio = 210 / 297) {
  const pages = [...project.pages].sort((a, b) => a - b);
  const index = Math.max(0, pages.indexOf(page));
  const count = pages.length;
  const size = fitPage(aspectRatio, 760, 700);
  const foreground = fitPage(aspectRatio, 1400, 900);
  const entry = settle(frame / LOCKED_TIMING.entryFrames);
  const layerStart = LOCKED_TIMING.entryFrames + LOCKED_TIMING.settleFrames + index * LOCKED_TIMING.layerGap;
  const layer = smooth((frame - layerStart) / LOCKED_TIMING.layerFrames);
  const step = count > 1 ? Math.min(22, 250 / (count - 1)) : 0;
  const displacement = (index - (count - 1) / 2) * step;
  let centerX = 960 + displacement * layer;
  let centerY = 550 - displacement * .58 * layer;
  let rotation = count > 1 ? -4 : 0;
  if (project.entrance === 'up') centerY += (1 - entry) * 1240;
  if (project.entrance === 'right') centerX -= (1 - entry) * 1900;
  if (project.entrance === 'gather') {
    const angle = index * 2.399963229728653;
    centerX += Math.cos(angle) * (1200 + index % 3 * 90) * (1 - entry);
    centerY += Math.sin(angle) * (850 + index % 3 * 90) * (1 - entry);
    rotation += (index % 2 ? 22 : -22) * (1 - entry);
  }
  const highlight = getHighlightState(project, frame, page);
  const lift = highlight.lift;
  const width = mix(size.width, foreground.width, lift);
  const height = mix(size.height, foreground.height, lift);
  centerX = mix(centerX, 960, lift);
  centerY = mix(centerY, 540, lift);
  rotation = lift === 1 ? 0 : rotation * (1 - lift);
  return {
    x: centerX - width / 2, y: centerY - height / 2, width, height, rotation,
    opacity: 1, zIndex: count - index,
    depth: -index * 8 * layer * (1 - lift) + lift,
    rotationX: lift === 0 || lift === 1 ? 0 : -16 * Math.sin(Math.PI * lift),
    liftProgress: lift, highlightProgress: highlight.progress,
  };
}
