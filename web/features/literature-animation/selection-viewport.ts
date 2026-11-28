// 文献框选局部几何：原页归一化坐标与单页重绘预算，不进入工程数据。
export function pagePoint(clientX: number, clientY: number, bounds: Pick<DOMRect, 'left'|'top'|'width'|'height'>) {
  if (bounds.width <= 0 || bounds.height <= 0) return null;
  return {x: Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width)),
    y: Math.max(0, Math.min(1, (clientY - bounds.top) / bounds.height))};
}

// The saved focus region includes the text immediately above the stroke; the renderer uses its bottom edge.
export function underlineFocusRect(start: {x:number;y:number}, endX: number) {
  const height = Math.min(start.y, .06);
  return {x: Math.min(start.x, endX), y: start.y - height, width: Math.abs(start.x - endX), height};
}

export function pageRenderWidth(cssWidth: number, ratio: number, dpr: number) {
  if (![cssWidth, ratio, dpr].every(value => Number.isFinite(value) && value > 0)) return 1;
  // 单页16MP/8192边长预算；滚轮仍可继续放大，但不无限分配PDF画布。
  let limit = Math.floor(Math.min(8192, 8192 * ratio, Math.sqrt(16 * 1024 * 1024 * ratio)));
  while (limit > 1 && limit * Math.ceil(limit / ratio) > 16 * 1024 * 1024) limit--;
  return Math.max(1, Math.min(limit, Math.ceil(cssWidth * dpr / 128) * 128));
}

export function compositionMarkZoom(stage: HTMLElement, frame: number, page: number, kind: 'highlight'|'underline', ordinal: number,
  rect: {x:number;y:number;width:number;height:number}) {
  const scene=stage.querySelector(`[data-reveal-frame="${frame}"]`);
  const candidates=scene?.querySelectorAll<HTMLElement>(`[data-reveal-highlight="${page}"][data-reveal-mark="${kind}"]`);
  const layer=candidates?.item(ordinal),near=(value:number,target:number)=>Math.abs(value-target)<.002;
  if(!layer)return null;
  const {style,dataset}=layer,progress=Number(dataset.progress);
  if(!progress||!near(parseFloat(style.top),rect.y*100)||!near(parseFloat(style.left),rect.x*100)||
    !near(parseFloat(style.height),rect.height*100)||!near(parseFloat(style.width)/progress,rect.width*100))return null;
  const stageBox=stage.getBoundingClientRect(),markBox=layer.getBoundingClientRect();
  const left=Math.max(stageBox.left,markBox.left),right=Math.min(stageBox.right,markBox.right);
  const top=Math.max(stageBox.top,markBox.top),bottom=Math.min(stageBox.bottom,markBox.bottom);
  if(right<=left||bottom<=top)return null;
  const {width,height}=stageBox,scale=Math.max(1.35,Math.min(3,width*.82/(right-left),height*.72/(bottom-top)));
  // Clamp the crop at the frame edges, so all pixels come from the arranged shot.
  const translate=(center:number,size:number)=>Math.max(size*(1-scale),Math.min(0,size/2-center*scale));
  const x=translate((left+right)/2-stageBox.left,width),y=translate((top+bottom)/2-stageBox.top,height);
  return {layer,transform:`translate(${x}px,${y}px) scale(${scale})`};
}
