import type { ReadingProgress } from '@pdfbook/shared';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { PageSize } from '../pdf/page-size';
import { PdfPage } from '../pdf/PdfDocument';
import {
  createPageLayout,
  findCurrentPage,
  findPagesBetween,
  getPageWidth,
  getReadingProgress,
  getScrollTop,
  moveScroll,
  type PageLayout,
} from './page-layout';

interface PageScrollerProps {
  pageCount: number;
  firstPageSize: PageSize;
  /** Dónde empezar. Se usa la del primer render. */
  initialProgress: ReadingProgress | null;
  onCurrentPageChange: (page: number) => void;
  /** Se llama al abrir y en cada movimiento. */
  onProgress: (progress: ReadingProgress) => void;
}

interface Viewport {
  scrollTop: number;
  width: number;
  height: number;
}

/** Scroll continuo. Solo existen en el DOM las páginas visibles y las que están por aparecer. */
export function PageScroller({
  pageCount,
  firstPageSize,
  initialProgress,
  onCurrentPageChange,
  onProgress,
}: PageScrollerProps) {
  const ref = useRef<HTMLDivElement>(null);
  /** `null` hasta medir el espacio disponible. */
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [knownSizes, setKnownSizes] = useState<ReadonlyMap<number, PageSize>>(new Map());

  const pageWidth = viewport && getPageWidth(viewport.width);
  const layout = useMemo(
    () =>
      pageWidth === null
        ? null
        : createPageLayout({ pageCount, pageWidth, knownSizes, estimatedSize: firstPageSize }),
    [pageCount, pageWidth, knownSizes, firstPageSize],
  );

  /**
   * La posición a retomar, hasta que se scrollea por primera vez. Las páginas de alrededor pueden
   * cambiar de tamaño al cargarse: mientras tanto se vuelve siempre al lugar guardado.
   */
  const resuming = useRef(initialProgress);
  /** El último scroll que puso el lector, para distinguirlo del de la persona. */
  const ownScrollTop = useRef(0);

  const readViewport = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    const { scrollTop, clientWidth, clientHeight } = element;
    if (Math.abs(scrollTop - ownScrollTop.current) > 1) resuming.current = null;
    setViewport({ scrollTop, width: clientWidth, height: clientHeight });
  }, []);

  // Calcula el lugar antes de renderizar, así no se cargan las primeras páginas para nada.
  const measureFirstTime = useEffectEvent((element: HTMLElement) => {
    const { clientWidth: width, clientHeight: height } = element;
    const firstLayout = createPageLayout({
      pageCount,
      pageWidth: getPageWidth(width),
      knownSizes,
      estimatedSize: firstPageSize,
    });
    const scrollTop = initialProgress ? getScrollTop(firstLayout, initialProgress, height) : 0;
    setViewport({ scrollTop, width, height });
  });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    // Para poder scrollear con el teclado sin hacer clic antes.
    element.focus({ preventScroll: true });
    const observer = new ResizeObserver(readViewport);
    observer.observe(element);
    measureFirstTime(element);
    return () => observer.disconnect();
  }, [readViewport]);

  // Si cambia el tamaño de alguna página, corrige el scroll antes de que se vea el salto.
  const previousLayout = useRef<PageLayout>(null);
  const keepPosition = useEffectEvent((next: PageLayout) => {
    const element = ref.current;
    const previous = previousLayout.current;
    previousLayout.current = next;
    if (!element || !viewport) return;

    if (!previous || resuming.current) {
      element.scrollTop = resuming.current
        ? getScrollTop(next, resuming.current, viewport.height)
        : viewport.scrollTop;
      // El navegador puede redondearlo.
      ownScrollTop.current = element.scrollTop;
      readViewport();
      return;
    }

    // Si el contenido se achicó, el navegador ya pudo haber recortado el scroll.
    const limit = element.scrollHeight - element.clientHeight;
    const wasCut = element.scrollTop >= limit - 1 && viewport.scrollTop > element.scrollTop;
    const scrollTop = wasCut ? viewport.scrollTop : element.scrollTop;
    const target = moveScroll(previous, next, { scrollTop, viewportHeight: viewport.height });
    if (Math.abs(target - element.scrollTop) < 0.5) return;
    element.scrollTop = target;
    readViewport();
  });
  useLayoutEffect(() => {
    if (layout) keepPosition(layout);
  }, [layout]);

  const currentPage =
    layout && viewport ? findCurrentPage(layout, viewport.scrollTop, viewport.height) : null;
  const notifyCurrentPage = useEffectEvent(onCurrentPageChange);
  useEffect(() => {
    if (currentPage !== null) notifyCurrentPage(currentPage);
  }, [currentPage]);

  const notifyProgress = useEffectEvent((pages: PageLayout, { scrollTop, height }: Viewport) => {
    onProgress(resuming.current ?? getReadingProgress(pages, scrollTop, height));
  });
  useEffect(() => {
    if (layout && viewport) notifyProgress(layout, viewport);
  }, [layout, viewport]);

  const handleSize = useCallback(
    (page: number, size: PageSize) => {
      setKnownSizes((current) => {
        const { width, height } = current.get(page) ?? firstPageSize;
        if (width === size.width && height === size.height) return current;
        return new Map(current).set(page, size);
      });
    },
    [firstPageSize],
  );

  return (
    <div
      ref={ref}
      className="page-scroller"
      role="region"
      aria-label="Páginas del libro"
      tabIndex={0}
      onScroll={readViewport}
    >
      {layout && viewport && (
        <div className="page-list" style={{ height: layout.totalHeight }}>
          {findPagesBetween(
            layout,
            viewport.scrollTop - viewport.height,
            viewport.scrollTop + 2 * viewport.height,
          ).map((page) => {
            const height = layout.heights[page - 1]!;
            return (
              <div
                key={page}
                className="page-slot"
                style={{ top: layout.tops[page - 1], width: layout.pageWidth, height }}
              >
                <PdfPage
                  pageNumber={page}
                  width={layout.pageWidth}
                  height={height}
                  onSize={handleSize}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
