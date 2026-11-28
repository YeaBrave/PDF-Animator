/** @jsxRuntime automatic @jsxImportSource react */
import { useContext, useEffect, useState } from 'react';
import { Page } from 'react-pdf';
import { PdfRuntimeContext, usePdfRenderGate } from './pdf-runtime';

interface PdfPageProps {
  src: string; pageNumber: number; width?: number; height?: number;
  renderScale?: number; onLoadSuccess?: (numPages: number) => void;
}

function RenderedPage({pageNumber, width = 400, height, renderScale = 1, onLoadSuccess}: PdfPageProps) {
  const [visible, setVisible] = useState(false);
  const {numPages} = useContext(PdfRuntimeContext);
  const {finish, fail} = usePdfRenderGate(`渲染第 ${pageNumber} 页`);
  useEffect(() => { if (visible) finish(); }, [visible, finish]);
  useEffect(() => { if (numPages) onLoadSuccess?.(numPages); }, [numPages, onLoadSuccess]);
  return <div style={{opacity: visible ? 1 : 0}}>
    <Page pageNumber={pageNumber} width={width} height={height} devicePixelRatio={renderScale}
      renderTextLayer={false} renderAnnotationLayer={false} loading={null}
      onRenderSuccess={() => setVisible(true)} onRenderError={fail} onLoadError={fail}/>
  </div>;
}

export const PdfPage: React.FC<PdfPageProps> = props =>
  <RenderedPage key={`${props.src}:${props.pageNumber}:${props.width}:${props.height}:${props.renderScale}`} {...props}/>;
