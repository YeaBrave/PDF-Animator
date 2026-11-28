/** @jsxRuntime automatic @jsxImportSource react */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Document } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfRuntimeContext, pdfOptions, resolvePdfAsset, usePdfRenderGate } from './pdf-runtime';

interface PdfPreloaderProps { src: string; pages: number[]; children: React.ReactNode; language?: 'en'|'zh'|'ja'|'de'|'fr'|'es'; }

function SharedDocument({src, pages, children, language}: PdfPreloaderProps) {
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
  const labels={
    en:['Loading PDF pages…','Could not read the PDF','Import a PDF document'],
    zh:['正在读取 PDF 页面…','PDF 读取失败','请导入 PDF 文件'],
    ja:['PDFページを読み込み中…','PDFを読み込めません','PDF文献を読み込んでください'],
    de:['PDF-Seiten werden geladen…','PDF konnte nicht gelesen werden','Ein PDF-Dokument importieren'],
    fr:['Chargement des pages PDF…','Le PDF n’a pas pu être lu','Importer un document PDF'],
    es:['Cargando páginas PDF…','No se pudo leer el PDF','Importa un documento PDF'],
  }[language??'en'];
  const loading=<div style={{color:'#b8bdd2',padding:40}}>{labels[0]}</div>;
  if (!source) return loading;
  return <Document file={source} options={pdfOptions} loading={loading}
    error={<div>{labels[1]}</div>} noData={<div>{labels[2]}</div>} onLoadSuccess={loaded} onLoadError={fail} onSourceError={fail}
    onPassword={() => fail(new Error('请先移除 PDF 的密码保护，再重新导入'))}
    className="pdf-showcase-document">
    {metadata && <PdfRuntimeContext.Provider value={metadata}>{children}</PdfRuntimeContext.Provider>}
  </Document>;
}

export function PdfPreloader(props: PdfPreloaderProps) {
  return <SharedDocument key={`${props.src}:${props.pages.join(',')}`} {...props}/>;
}
