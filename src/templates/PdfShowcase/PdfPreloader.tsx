import { useCallback, useEffect, useRef, useState } from 'react';
import { Document } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfRuntimeContext, pdfOptions, resolvePdfAsset, usePdfRenderGate } from './pdf-runtime';

interface PdfPreloaderProps { src: string; pages: number[]; children: React.ReactNode; }

function SharedDocument({src, pages, children}: PdfPreloaderProps) {
  const [source, setSource] = useState<ArrayBuffer | null>(null);
  const [metadata, setMetadata] = useState<{numPages: number; aspectRatios: Record<number, number>} | null>(null);
  const active = useRef(true);
  const {finish, fail} = usePdfRenderGate('读取 PDF');
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { if (metadata) finish(); }, [metadata, finish]);
  useEffect(() => {
    // Cancel an unfinished local fetch before creating a PDF worker, avoiding worker teardown/network races.
    const controller = new AbortController();
    void fetch(resolvePdfAsset(src), {signal: controller.signal}).then(response => {
      if (!response.ok) throw new Error(`PDF 请求失败（${response.status}）`);
      return response.arrayBuffer();
    }).then(data => {if (active.current) setSource(data);}).catch(error => {
      if (active.current && !controller.signal.aborted) fail(error);
    });
    return () => controller.abort();
  }, [src, fail]);
  const loaded = useCallback(async (pdf: PDFDocumentProxy) => {
    try {
      const aspectRatios: Record<number, number> = {};
      for (const pageNumber of pages) {
        if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) throw Error(`第 ${pageNumber} 页超出文档范围`);
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({scale: 1});
        aspectRatios[pageNumber] = viewport.width / viewport.height;
      }
      if (active.current) setMetadata({numPages: pdf.numPages, aspectRatios});
    } catch (error) { if (active.current) fail(error); }
  }, [pages, fail]);
  if (!source) return <div style={{color: '#b8bdd2', padding: 40}}>正在读取 PDF 页面…</div>;
  return <Document file={source} options={pdfOptions} loading={<div style={{color: '#b8bdd2', padding: 40}}>正在读取 PDF 页面…</div>}
    error={<div>PDF 读取失败</div>} noData={<div>请导入 PDF 文件</div>} onLoadSuccess={loaded} onLoadError={fail} onSourceError={fail}
    onPassword={() => fail(new Error('请先移除 PDF 的密码保护，再重新导入'))}
    className="pdf-showcase-document">
    {metadata && <PdfRuntimeContext.Provider value={metadata}>{children}</PdfRuntimeContext.Provider>}
  </Document>;
}

export function PdfPreloader(props: PdfPreloaderProps) {
  return <SharedDocument key={`${props.src}:${props.pages.join(',')}`} {...props}/>;
}
