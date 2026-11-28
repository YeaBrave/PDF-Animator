/** @jsxRuntime automatic @jsxImportSource react */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { staticFile, useDelayRender } from 'remotion';
import { pdfjs } from 'react-pdf';

export function resolvePdfAsset(src: string) {
  return src.startsWith('/') && !src.startsWith('/api/') ? staticFile(src.slice(1)) : src;
}

pdfjs.GlobalWorkerOptions.workerSrc = staticFile('literature-animation/pdfjs/pdf.worker.min.mjs');
export const pdfOptions = {
  cMapUrl: staticFile('literature-animation/pdfjs/cmaps/'), cMapPacked: true,
  standardFontDataUrl: staticFile('literature-animation/pdfjs/standard_fonts/'),
  wasmUrl: staticFile('literature-animation/pdfjs/wasm/'), isEvalSupported: false,
};

export const PdfRuntimeContext = createContext<{ numPages: number; aspectRatios: Record<number, number> }>({numPages: 0, aspectRatios: {}});
export function usePdfAspectRatio(page: number, fallback = 9 / 16) {
  return useContext(PdfRuntimeContext).aspectRatios[page] ?? fallback;
}

export function usePdfRenderGate(label: string) {
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const [handle] = useState(() => delayRender(label, {timeoutInMilliseconds: 60000}));
  const released = useRef(false);
  const [error, setError] = useState<Error | null>(null);
  const finish = useCallback(() => {
    if (!released.current) { released.current = true; continueRender(handle); }
  }, [continueRender, handle]);
  useEffect(() => finish, [finish]);
  const fail = useCallback((reason: unknown) => {
    const message = reason instanceof Error ? reason.message : String(reason);
    setError(new Error(`${label}失败：${message}`));
  }, [label]);
  if (error) cancelRender(error);
  return {finish, fail};
}
