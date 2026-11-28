export function visiblePagesWithFocus(pages: number[], limit: number, focusPage: number) {
  const visible = pages.slice(0, Math.max(1, limit));
  if (!visible.includes(focusPage)) visible[visible.length - 1] = focusPage;
  return visible;
}

export function audioEnvelope(frame: number, duration: number, fps: number, volume = .5) {
  const fade = Math.max(1, Math.min(fps * 2, duration / 2));
  return Math.max(0, Math.min(1, frame / fade, (duration - frame) / fade)) * volume;
}

export function sequenceScript<T extends {type: string; duration: number; page?: number}>(script: T[], firstPage: number) {
  let currentFrame = 0, previousPage = firstPage, highlightIndex = 0;
  return script.map((item, index) => {
    const from = currentFrame, lastFocusedPage = previousPage;
    currentFrame += item.duration;
    if (item.type !== 'stack' && typeof item.page === 'number') {
      highlightIndex++;
      previousPage = item.page;
    }
    return {...item, from, index, highlightIndex: item.type === 'stack' ? 0 : highlightIndex,
      lastFocusedPage: item.type === 'switch' || item.type === 'fan' ? lastFocusedPage : undefined};
  });
}
