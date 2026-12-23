import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Document, Page, pdfjs, type DocumentProps, type PageProps } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { getDestinationTop, toOutline, type OutlineItem, type PageTarget } from './destination';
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

export interface OpenDocument {
  pageCount: number;
  firstPageSize: PageSize;
  loadOutline: () => Promise<OutlineItem[]>;
  /** `null` si el destino no existe. */
  findTarget: (destination: unknown) => Promise<PageTarget | null>;
}

export type LoadRange = (begin: number, end: number, signal: AbortSignal) => Promise<ArrayBuffer>;

function getPageSize(page: Pick<LoadedPage, 'getViewport'>): PageSize {
  const { width, height } = page.getViewport({ scale: 1 });
  return { width, height };
}

async function findTarget(document: LoadedDocument, destination: unknown) {
  const explicit =
    typeof destination === 'string' ? await document.getDestination(destination) : destination;
  if (!Array.isArray(explicit)) return null;

  const [pageRef] = explicit as unknown[];
  const pageIndex =
    typeof pageRef === 'number'
      ? pageRef
      : await document.getPageIndex(pageRef as Parameters<typeof document.getPageIndex>[0]);
  if (pageIndex < 0 || pageIndex >= document.numPages) return null;

  const top = getDestinationTop(explicit);
  if (top === null) return { page: pageIndex + 1, offset: 0 };
  const viewport = (await document.getPage(pageIndex + 1)).getViewport({ scale: 1 });
  const y = viewport.convertToViewportPoint(0, top)[1] as number;
  return { page: pageIndex + 1, offset: Math.min(1, Math.max(0, y / viewport.height)) };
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
  onLoad: (document: OpenDocument) => void;
  onError: (error: unknown) => void;
  /** Falló la descarga de una parte. Con `retry` sigue desde donde quedó. */
  onDownloadError: (error: unknown, retry: () => void) => void;
  /** Clic en un enlace a otro lugar del libro. */
  onLinkClick: (destination: unknown) => void;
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
  onLinkClick,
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

  // react-pdf se queda con la función del primer render, así que lee la última desde acá.
  const latestOnLinkClick = useRef(onLinkClick);
  useEffect(() => {
    latestOnLinkClick.current = onLinkClick;
  });

  async function handleLoad(document: LoadedDocument) {
    try {
      const firstPage = await document.getPage(1);
      onLoad({
        pageCount: document.numPages,
        firstPageSize: getPageSize(firstPage),
        loadOutline: async () => toOutline(await document.getOutline()),
        findTarget: (destination) => findTarget(document, destination),
      });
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
      onItemClick={({ dest }) => latestOnLinkClick.current(dest)}
      externalLinkTarget="_blank"
    >
      {children}
    </Document>
  );
}

const keepLinks: NonNullable<PageProps['filterAnnotations']> = ({ annotations }) =>
  annotations.filter(({ subtype }) => subtype === 'Link');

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
      // Las demás anotaciones ya están dibujadas en la página.
      filterAnnotations={keepLinks}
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
