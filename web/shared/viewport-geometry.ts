// 检视视窗纯几何：完整适配、鼠标锚点缩放与平移边界，不持有业务状态。
export function fitScale(width: number, height: number, imageWidth: number, imageHeight: number): number {
  return Math.min(width / imageWidth, height / imageHeight);
}

export function clampPan(value: number, imageSize: number, viewportSize: number): number {
  const limit = Math.max(0, (imageSize - viewportSize) / 2);
  return Math.max(-limit, Math.min(limit, value));
}

export function zoomOffset(offset: number, cursor: number, previous: number, next: number): number {
  return cursor - (cursor - offset) * next / previous;
}
