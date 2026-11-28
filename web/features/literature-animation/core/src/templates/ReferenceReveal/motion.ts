import {Easing} from 'remotion';

export type RevealProps = {
  src?: string; pages?: number[]; pageSources?: Record<number,string>; pdfPages?:Record<number,number>;aspectRatios?: Record<number,number>; background?: 'dark' | 'light' | 'transparent';
  focus?: 'reference' | 'small' | 'corner' | 'whole'; opacity?: 'weak' | 'medium' | 'strong'; aspectRatio?: number;
  frameAspectRatio?: '16:9' | '9:16' | '4:3' | '3:4';
};
export type RevealRect = {x: number; y: number; width: number; height: number};
export type RevealPage = {page: number; index: number; x: number; y: number; width: number; height: number; rotation: number; zIndex: number; depth: number; shadow: number};
export type RevealHighlight = {id: string; page: number; rect: RevealRect; progress: number; opacity: number};
export type RevealCamera = {centerX: number; centerY: number; scale: number};
export const DURATION = 198;
export const SCENE_FPS = 30;
export const OUTPUT_FPS = 60;
export const OUTPUT_DURATION = DURATION * OUTPUT_FPS / SCENE_FPS;
export const toSceneFrame = (frame: number, fps: number) => frame * SCENE_FPS / fps;
export const defaultRevealProps: RevealProps = {src: '/sample.pdf', pages: [1, 2, 3, 4], background: 'dark', focus: 'reference', opacity: 'medium', aspectRatio: 210 / 297};
export const READING_RECT: RevealRect = {x: .12, y: .205, width: .34, height: .075};
export const SAFE_AREA = {x: 96, y: 72, width: 1728, height: 936};
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const quint = (x: number) => {const t = clamp(x); return t * t * t * (10 + t * (-15 + 6 * t));};
const outEase = Easing.bezier(.4184, 0, .8400, .0885);
const inEase = Easing.bezier(.6870, .2125, .1498, 1);
const sweepEase = Easing.bezier(.3, 0, .7, 1);
const baseWidth = 946;
const baseRatio = 210 / 297;

export function selectedPages(props: RevealProps) {
  return [...new Set((props.pages ?? defaultRevealProps.pages!).filter(p => Number.isInteger(p) && p > 0))].sort((a, b) => a - b);
}

// These are screen-space marker measurements, not claims about the source application's camera.
function bezierEndpoint(x1: number, y1: number, x2: number, y2: number, end: boolean) {
  const dx = 3 * (end ? 1 - x2 : x1), dy = 3 * (end ? 1 - y2 : y1);
  const ddx = 6 * (end ? 1 - 2 * x2 + x1 : x2 - 2 * x1);
  const ddy = 6 * (end ? 1 - 2 * y2 + y1 : y2 - 2 * y1);
  return {v: dy / dx, a: (ddy * dx - dy * ddx) / (dx * dx * dx)};
}
const outEnd = bezierEndpoint(.4184, 0, .84, .0885, true);
const inStart = bezierEndpoint(.687, .2125, .1498, 1, false);
function joinQuintic(frame: number, start: number, end: number, p0: number, p1: number, v1 = 0, a1 = 0, v0 = 0, a0 = 0) {
  const duration = end - start, t = clamp((frame - start) / duration);
  const c1 = v0 * duration, c2 = a0 * duration * duration / 2;
  const A = p1 - p0 - c1 - c2, B = v1 * duration - c1 - 2 * c2, C = a1 * duration * duration - 2 * c2;
  return p0 + c1 * t + c2 * t * t + t ** 3 * (10 * A - 4 * B + C / 2) + t ** 4 * (-15 * A + 7 * B - C) + t ** 5 * (6 * A - 3 * B + C / 2);
}

function sampledTrack(points: readonly (readonly [number, number])[], startSlope = 0, endSlope = 0) {
  const intervals = points.slice(1).map((p, i) => p[0] - points[i][0]);
  const secants = points.slice(1).map((p, i) => (p[1] - points[i][1]) / intervals[i]);
  const slopes = points.map((_, i) => {
    if (i === 0) return startSlope;
    if (i === points.length - 1) return endSlope;
    const a = secants[i - 1], b = secants[i];
    if (a * b <= 0) return 0;
    const w1 = 2 * intervals[i] + intervals[i - 1], w2 = intervals[i] + 2 * intervals[i - 1];
    return (w1 + w2) / (w1 / a + w2 / b);
  });
  const accelerations = points.map((_, i) => i === 0 || i === points.length - 1 || slopes[i] === 0 ? 0
    : 2 * (secants[i] - secants[i - 1]) / (intervals[i] + intervals[i - 1]));
  return (frame: number) => {
    if (frame <= points[0][0]) return points[0][1];
    if (frame >= points[points.length - 1][0]) return points[points.length - 1][1];
    const i = points.findIndex((p, k) => k > 0 && p[0] >= frame) - 1;
    return joinQuintic(frame, points[i][0], points[i + 1][0], points[i][1], points[i + 1][1], slopes[i + 1], accelerations[i + 1], slopes[i], accelerations[i]);
  };
}
const entryTop = sampledTrack([[0, 1700], [12, 1045], [15, 897], [18, 639], [21, 421], [24, 284], [27, 199], [30, 145], [33, 114], [36, 100], [39, 100]]);
// Beta(3,8) CDF: one velocity peak, zero endpoint velocity/acceleration; RMS .779 marker pixels.
const scaleTrack = (frame: number) => {
  const t = clamp((frame - 61.75) / 19.25);
  return 1 + .15 * (1 - (1 - t) ** 8 * (1 + 8 * t + 36 * t * t));
};
const newY = sampledTrack([[57, 165], [60, 159.5], [63, 149.5], [66, 124.5], [69, 84.5], [72, 69], [75, 62], [78, 60], [81, 60]], -1.4, 0);
const oldY = sampledTrack([[48, 139.5], [51, 139], [54, 137.5], [57, 135], [60, 128], [63, 117], [66, 92.5]], 0, -9.5);

const outgoingX = (frame: number) => 1055 + 795 * outEase(clamp((frame - 48) / 18));
const incomingX = (frame: number) => 198 + 596 * inEase(clamp((frame - 57) / 24));
function derivatives(fn: (frame: number) => number, frame: number) {
  const h = .001, p = fn(frame), l = fn(frame - h), r = fn(frame + h);
  return {p, v: (r - l) / (2 * h), a: (r - 2 * p + l) / (h * h)};
}
const outgoingJoin = derivatives(outgoingX, 51), incomingJoin = derivatives(incomingX, 78);
function outgoingMarker(frame: number) {
  if (frame <= 66) return {x: frame < 51 ? joinQuintic(frame, 48, 51, 1055, outgoingJoin.p, outgoingJoin.v, outgoingJoin.a) : outgoingX(frame), y: oldY(frame)};
  // The marker leaves before the paper does. Decoded paper edges still show the old cover at
  // f67..71 (1139,1413,1620,1762,1861px); extending the marker's acceleration cleared it too early.
  // Release acceleration over .4f, then ease velocity to 68px/f by f72.2, never stopping on screen.
  const dt = frame - 66, acceleration = 795 / (18 * 18) * outEnd.a, velocity = 795 / 18 * outEnd.v;
  const ramp = .4, u = clamp(dt / ramp);
  let x = 1850 + velocity * Math.min(dt, ramp) + acceleration * ramp * ramp * (u * u / 2 - .5 * u ** 5 + .5 * u ** 6 - u ** 7 / 7);
  const peakVelocity = velocity + acceleration * ramp / 2;
  const integralQuint = (t: number) => 2.5 * t ** 4 - 3 * t ** 5 + t ** 6;
  if (dt > ramp) {
    const braking = Math.min(dt - ramp, 5.8), q = braking / 5.8;
    x += peakVelocity * braking + (68 - peakVelocity) * 5.8 * integralQuint(q);
  }
  if (frame > 72.2) x += 68 * Math.min(frame - 72.2, 28.8);
  // All tested reading cameras have cleared the cover before this off-screen C2 settlement.
  if (frame > 101) {const q = clamp((frame - 101) / 10); x += 680 * (q - integralQuint(q));}
  return {x, y: 92.5 - 9.5 * Math.min(dt, 8)};
}
function incomingMarker(frame: number, initialX: number, initialY: number) {
  return {
    x: frame < 57 ? joinQuintic(frame, 51, 57, initialX, 198, 596 / 24 * inStart.v, 596 / (24 * 24) * inStart.a)
      : frame < 78 ? incomingX(frame) : joinQuintic(frame, 78, 81, incomingJoin.p, 794, 0, 0, incomingJoin.v, incomingJoin.a),
    y: frame < 57 ? joinQuintic(frame, 49, 57, initialY, 165, -1.4) : newY(frame),
  };
}
function referenceCamera(frame: number): RevealCamera {
  const scale = scaleTrack(frame), p = (scale - 1) / .15;
  return {centerX: 960 - 220 * p, centerY: 540 + 20 * p, scale};
}
function ratioFor(page: number, props: RevealProps, aspects: Record<number, number>) {
  const ratio = aspects[page] ?? props.aspectRatio ?? baseRatio;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : baseRatio;
}
function pageStates(frame: number, props: RevealProps, aspects: Record<number, number>) {
  const pages = selectedPages(props), camera = referenceCamera(frame);
  const gapX = Math.min(22, 110 / Math.max(1, pages.length - 1));
  const gapY = Math.min(18, 90 / Math.max(1, pages.length - 1));
  return pages.map((page, index): RevealPage => {
    const width = baseWidth, height = width / ratioFor(page, props, aspects);
    let x = 156 - index * gapX, y = 100 + index * gapY;
    if (pages.length > 1 && index === 0) {
      const marker = outgoingMarker(frame);
      x = camera.centerX + (marker.x - 960) / camera.scale - 899;
      y = camera.centerY + (marker.y - 540) / camera.scale - 39.5;
    } else if (index === 1) {
      const marker = incomingMarker(frame, x + 42, y + 40);
      x = camera.centerX + (marker.x - 960) / camera.scale - 42;
      y = camera.centerY + (marker.y - 540) / camera.scale - 40;
    } else if (pages.length === 1) {
      // One source page remains one surface: no fabricated second document or outgoing duplicate.
      const p = quint((frame - 49) / 32);
      const targetX = camera.centerX + (794 - 960) / camera.scale - 42;
      const targetY = camera.centerY + (60 - 540) / camera.scale - 40;
      x = mix(x, targetX, p); y = mix(y, targetY, p);
    }
    const advance = index * Math.min(7 / 3, 9 / Math.max(1, pages.length - 1));
    y += entryTop(frame + advance) - 100;
    return {page, index, x, y, width, height, rotation: 0, zIndex: 100 - index, depth: index === 0 ? 0 : -index, shadow: index === 0 ? 18 : 13};
  });
}
function focusRect(focus: RevealProps['focus']): RevealRect {
  if (focus === 'corner') return {x: .60, y: .78, width: .34, height: .13};
  if (focus === 'whole') return {x: .025, y: .025, width: .95, height: .95};
  return READING_RECT;
}
function focusCamera(props: RevealProps, aspects: Record<number, number>): RevealCamera {
  const pages = pageStates(81, props, aspects), target = pages[Math.min(1, pages.length - 1)];
  const original = referenceCamera(81);
  if (!target || !props.focus || props.focus === 'reference') return original;
  const rect = focusRect(props.focus);
  const l = target.x + target.width * rect.x, t = target.y + target.height * rect.y;
  const r = l + target.width * rect.width, b = t + target.height * rect.height;
  // Padding is solved once for the whole reading move, not clamped anew on every frame.
  const pad = 24, safeW = SAFE_AREA.width - pad * 2, safeH = SAFE_AREA.height - pad * 2;
  const scale = Math.min(original.scale * (props.focus === 'whole' ? 1 : 1.32), safeW / (r - l), safeH / (b - t));
  const anchorX = props.focus === 'whole' ? 1120 : 1180;
  const centerX = (l + r) / 2 - (anchorX - 960) / scale;
  return {
    centerX: clamp(centerX, r - (960 - SAFE_AREA.x - pad) / scale, l + (960 - SAFE_AREA.x - pad) / scale),
    centerY: (t + b) / 2,
    scale,
  };
}
function focusScene(frame: number, props: RevealProps, aspects: Record<number, number>, pages: RevealPage[]) {
  const original = referenceCamera(frame);
  if (!props.focus || props.focus === 'reference' || frame <= 49) return {pages, camera: original};
  const startCamera = referenceCamera(49), target = focusCamera(props, aspects), p = quint((frame - 49) / 62);
  const camera = {centerX: mix(startCamera.centerX, target.centerX, p), centerY: mix(startCamera.centerY, target.centerY, p),
    scale: Math.exp(mix(Math.log(startCamera.scale), Math.log(target.scale), p))};
  // One screen-space move goes directly to the existing reading composition. Adding a second
  // camera ease to a stopped/opposing page ease creates a stall or a near-180-degree turn.
  // Shared progress preserves paper spacing/layer order. Only the outgoing cover keeps its
  // independent reveal trajectory, so it still uncovers the selected page rather than dragging the stack.
  const before = pageStates(49, props, aspects), after = pageStates(81, props, aspects);
  for (let i = 0; i < pages.length; i++) {
    if (i === 0 && pages.length > 1) continue;
    const sx = mix(960 + (before[i].x - startCamera.centerX) * startCamera.scale, 960 + (after[i].x - target.centerX) * target.scale, p);
    const sy = mix(540 + (before[i].y - startCamera.centerY) * startCamera.scale, 540 + (after[i].y - target.centerY) * target.scale, p);
    pages[i].x = camera.centerX + (sx - 960) / camera.scale;
    pages[i].y = camera.centerY + (sy - 540) / camera.scale;
  }
  return {pages, camera};
}
function highlightStates(frame: number, props: RevealProps, pages: RevealPage[]): RevealHighlight[] {
  if (!pages.length) return [];
  const opacity = ({weak: .22, medium: .38, strong: .55})[props.opacity ?? 'medium'];
  const target = pages[Math.min(1, pages.length - 1)].page;
  if (props.focus && props.focus !== 'reference') return [{id: 'focus', page: target, rect: focusRect(props.focus), progress: sweepEase(clamp((frame - 111) / 15)), opacity}];
  const result = [0, 1, 2].map(i => ({id: `reading-${i}`, page: target,
    rect: {x: READING_RECT.x, y: READING_RECT.y + i * .024, width: READING_RECT.width - (i === 2 ? .055 : 0), height: .019},
    progress: sweepEase(clamp((frame - 75 - i * 2) / 12)), opacity}));
  if (pages.length > 2) for (let i = 0; i < 2; i++) result.push({id: `context-${i}`, page: pages[2].page,
    rect: {x: .05, y: .485 + i * .02, width: .36 - i * .045, height: .018},
    progress: sweepEase(clamp((frame - 69 - i * 2) / 12)), opacity});
  return result;
}

export function getScene(frame: number, props: RevealProps = defaultRevealProps, aspectRatios: Record<number, number> = {}) {
  const f = clamp(Number.isFinite(frame) ? frame : 0, 0, DURATION - 1);
  const {pages, camera} = focusScene(f, props, aspectRatios, pageStates(f, props, aspectRatios));
  if (f > 150 && pages.length) {
    const left = Math.min(...pages.map(p => 960 + (p.x - camera.centerX) * camera.scale));
    const offset = (1920 + 160 - left) / camera.scale * quint((f - 150) / 47);
    for (const page of pages) page.x += offset;
  }
  const highlights = highlightStates(f, props, pages);
  const phase = f < 40 ? 'entrance' : f < 49 ? 'establish' : f < 69 ? 'reveal' : f < 94 ? 'handoff' : f < 127 ? 'read' : f < 150 ? 'extended-read' : 'exit';
  const labels = {entrance: '错相下入', establish: '纸摞阅读', reveal: '旧页右退 · 后页显露', handoff: '右前页接位 · 扫入高亮', read: '阅读保持', 'extended-read': '延长阅读（设计补齐）', exit: '右向出场（设计补齐）'};
  return {frame: f, pages, camera, highlights, highlight: highlights[0] ?? null, phase, phaseLabel: labels[phase], safeArea: SAFE_AREA};
}
