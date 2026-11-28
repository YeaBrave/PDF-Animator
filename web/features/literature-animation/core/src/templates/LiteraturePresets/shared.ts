import type {RevealProps, RevealRect, RevealPage, RevealCamera, RevealHighlight} from '../ReferenceReveal/motion';
import type {EditorMark} from '../../../shared/literature-marks.ts';
export type {RevealProps, RevealRect, RevealPage, RevealCamera, RevealHighlight};
export type PresetScene = {pages: RevealPage[]; camera: RevealCamera; highlights: (RevealHighlight & {mark?:EditorMark})[]; phaseLabel: string};
export type PresetSpec = {
  id: string; name: string; description: string; referenceFile: string;
  referenceFps: number; referenceFrames: number; durationSeconds: number; defaultPages: number;
  entryEnd: number; focusStart: number; readStart: number; exitStart: number; sourceNote: string;
  sample: (tSeconds: number, props: RevealProps, aspects: Record<number, number>) => PresetScene;
};
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const progress = (t: number, start: number, end: number) => clamp((t - start) / Math.max(.001, end - start));
export const quint = (x: number) => {const t = clamp(x); return t*t*t*(10+t*(-15+6*t));};
export const selectedPages = (props: RevealProps, count = 4) => [...new Set((props.pages ?? Array.from({length: count}, (_, i) => i+1)).filter(p => Number.isInteger(p) && p > 0))];
export function ratioFor(page: number, props: RevealProps, aspects: Record<number, number>) {
  const ratio = aspects[page] ?? props.aspectRatio ?? 210/297;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 210/297;
}
export function makePage(page: number, index: number, x: number, y: number, width: number, rotation: number, props: RevealProps, aspects: Record<number, number>): RevealPage {
  return {page, index, x, y, width, height: width/ratioFor(page, props, aspects), rotation, zIndex: 100-index, depth: -index, shadow: 16};
}
export function mixCamera(a: RevealCamera, b: RevealCamera, p: number): RevealCamera {
  return {centerX: mix(a.centerX,b.centerX,p), centerY: mix(a.centerY,b.centerY,p), scale: Math.exp(mix(Math.log(a.scale),Math.log(b.scale),p))};
}
export function worldPoint(page: RevealPage, x: number, y: number) {
  const a = page.rotation * Math.PI/180, dx = (x-.5)*page.width, dy = (y-.5)*page.height;
  return {x: page.x+page.width/2+dx*Math.cos(a)-dy*Math.sin(a), y: page.y+page.height/2+dx*Math.sin(a)+dy*Math.cos(a)};
}
export function rectBounds(page: RevealPage, rect: RevealRect) {
  const points = [[rect.x,rect.y],[rect.x+rect.width,rect.y],[rect.x,rect.y+rect.height],[rect.x+rect.width,rect.y+rect.height]].map(([x,y])=>worldPoint(page,x,y));
  const left=Math.min(...points.map(p=>p.x)), top=Math.min(...points.map(p=>p.y));
  const right=Math.max(...points.map(p=>p.x)), bottom=Math.max(...points.map(p=>p.y));
  return {left,top,right,bottom,width:right-left,height:bottom-top};
}
export function focusRect(props: RevealProps, reference: RevealRect): RevealRect {
  if (props.focus === 'whole') return {x:.025,y:.025,width:.95,height:.95};
  if (props.focus === 'corner') return {x:.60,y:.78,width:.34,height:.13};
  if (props.focus === 'small') return {x:.16,y:.24,width:.34,height:.075};
  return reference;
}
export function focusCamera(page: RevealPage, rect: RevealRect, desiredScale: number): RevealCamera {
  const b=rectBounds(page,rect);
  return {centerX:(b.left+b.right)/2,centerY:(b.top+b.bottom)/2,scale:Math.min(desiredScale,1680/b.width,888/b.height)};
}
export const highlightOpacity = (props: RevealProps) => ({weak:.22,medium:.38,strong:.55})[props.opacity ?? 'medium'];
export function makeHighlight(page: number, rect: RevealRect, t: number, start: number, end: number, props: RevealProps, id = 'focus'): RevealHighlight {
  return {id,page,rect,progress:quint(progress(t,start,end)),opacity:highlightOpacity(props)};
}
// Solve the translation using all rotated corners; the entire paper, not only its anchor, leaves frame.
export function exitPages(pages: RevealPage[], camera: RevealCamera, t: number, start: number, end: number, direction: 'left'|'right'|'up'|'down'): RevealPage[] {
  if (t <= start || !pages.length) return pages;
  const bounds=pages.map(p=>rectBounds(p,{x:0,y:0,width:1,height:1}));
  const minX=Math.min(...bounds.map(b=>b.left)),maxX=Math.max(...bounds.map(b=>b.right));
  const minY=Math.min(...bounds.map(b=>b.top)),maxY=Math.max(...bounds.map(b=>b.bottom));
  const q=quint(progress(t,start,end)),pad=120/camera.scale;
  const dx=direction==='right' ? camera.centerX+960/camera.scale+pad-minX : direction==='left' ? camera.centerX-960/camera.scale-pad-maxX : 0;
  const dy=direction==='down' ? camera.centerY+540/camera.scale+pad-minY : direction==='up' ? camera.centerY-540/camera.scale-pad-maxY : 0;
  return pages.map(p=>({...p,x:p.x+dx*q,y:p.y+dy*q}));
}
