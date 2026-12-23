import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Document, Page, pdfjs, type DocumentProps, type PageProps } from 'react-pdf';
import 'react-pdf/dist/Page/TextLayer.css';
import { getCanvasPixelRatio, type PageSize } from './page-size';
import { PDFJS_ASSET_OPTIONS, PDFJS_WORKER_URL } from './pdfjs-assets';
import { createRangeLoader } from './range-loader';

// Es el componente propio de renderizado: el resto del lector no conoce react-pdf.
pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;

const OPTIONS = {
  ...PDFJS_ASSET_OPTIONS,
  // Pide solo lo que hace falta para las páginas en pantalla, no el libro entero.
  disableAutoFetch: true,
  rangeChunkSize: 256 * 1024,
};

type LoadedDocument = Parameters<NonNullable<DocumentProps['onLoadSuccess']>>[0];
type LoadedPage = Parameters<NonNullable<PageProps['onLoadSuccess']>>[0];

export type LoadRange = (begin: number, end: number, signal: AbortSignal) => Promise<ArrayBuffer>;

function getPageSize(page: Pick<LoadedPage, 'getViewport'>): PageSize {
  const { width, height } = page.getViewport({ scale: 1 });
  return { width, height };
}

interface RangeSourceOptions {
  fileSize: number;
  loadRange: LoadRange;
  onError: (error: unknown) => void;
}

/**
 * PDF.js fija los headers al abrir el archivo, y el access token vence en plena lectura. Por eso
 * cada parte se pide con el cliente de la API, que lo renueva.
 */
function createRangeSource({ fileSize, loadRange, onError }: RangeSourceOptions) {
  class RangeTransport extends pdfjs.PDFDataRangeTransport {
    override requestDataRange(begin: number, end: number) {
      void loader.request(begin, end);
    }
    override abort() {
      loader.abort();
    }
  }

  const transport = new RangeTransport(fileSize, null);
  const loader = createRangeLoader({
    loadRange,
    onRange: (begin, chunk) => transport.onDataRange(begin, new Uint8Array(chunk)),
    onError,
  });
  return { file: { range: transport }, retry: loader.retry };
}

interface PdfDocumentProps {
  className?: string;
  /** En bytes. */
  fileSize: number;
  /** Se usa la del primer render: para abrir otro archivo hay que cambiar la `key`. */
  loadRange: LoadRange;
  onLoad: (document: { pageCount: number; firstPageSize: PageSize }) => void;
  onError: (error: unknown) => void;
  /** Falló la descarga de una parte. Con `retry` sigue desde donde quedó. */
  onDownloadError: (error: unknown, retry: () => void) => void;
  /** Se muestra mientras se abre. */
  loading: ReactNode;
  children: ReactNode;
}

export function PdfDocument({
  className,
  fileSize,
  loadRange,
  onLoad,
  onError,
  onDownloadError,
  loading,
  children,
}: PdfDocumentProps) {
  const [source] = useState(() => {
    const created = createRangeSource({
      fileSize,
      loadRange,
      onError: (error) => onDownloadError(error, created.retry),
    });
    return created;
  });

  async function handleLoad(document: LoadedDocument) {
    try {
      const firstPage = await document.getPage(1);
      onLoad({ pageCount: document.numPages, firstPageSize: getPageSize(firstPage) });
    } catch (error) {
      onError(error);
    }
  }

  return (
    <Document
      className={className}
      file={source.file}
      options={OPTIONS}
      suspense={false}
      loading={loading}
      error=""
      onLoadSuccess={(document) => void handleLoad(document)}
      onLoadError={onError}
    >
      {children}
    </Document>
  );
}

interface PdfPageProps {
  pageNumber: number;
  /** En píxeles de CSS. */
  width: number;
  height: number;
  /** Avisa el tamaño real, que se conoce recién al cargar la página. */
  onSize: (pageNumber: number, size: PageSize) => void;
}

/** Va adentro de `PdfDocument`. */
export const PdfPage = memo(function PdfPage({ pageNumber, width, height, onSize }: PdfPageProps) {
  const pageRef = useRef<LoadedPage>(null);

  // react-pdf no libera las imágenes ya decodificadas de las páginas que dejan de verse.
  useEffect(
    () => () => {
      pageRef.current?.cleanup();
    },
    [],
  );

  return (
    <Page
      pageNumber={pageNumber}
      width={width}
      devicePixelRatio={getCanvasPixelRatio({ width, height }, window.devicePixelRatio)}
      // Los enlaces del PDF necesitan poder saltar de página.
      renderAnnotationLayer={false}
      suspense={false}
      loading=""
      error={<p className="page-error muted">No pudimos mostrar esta página.</p>}
      onLoadSuccess={(page) => {
        pageRef.current = page;
        onSize(pageNumber, getPageSize(page));
      }}
    />
  );
});
