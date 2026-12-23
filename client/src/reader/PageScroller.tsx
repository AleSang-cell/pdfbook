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
  moveScroll,
  type PageLayout,
} from './page-layout';

interface PageScrollerProps {
  pageCount: number;
  firstPageSize: PageSize;
  onCurrentPageChange: (page: number) => void;
}

interface Viewport {
  scrollTop: number;
  width: number;
  height: number;
}

/** Scroll continuo. Solo existen en el DOM las páginas visibles y las que están por aparecer. */
export function PageScroller({ pageCount, firstPageSize, onCurrentPageChange }: PageScrollerProps) {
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

  const readViewport = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    const { scrollTop, clientWidth, clientHeight } = element;
    setViewport({ scrollTop, width: clientWidth, height: clientHeight });
  }, []);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    // Para poder scrollear con el teclado sin hacer clic antes.
    element.focus({ preventScroll: true });
    const observer = new ResizeObserver(readViewport);
    observer.observe(element);
    readViewport();
    return () => observer.disconnect();
  }, [readViewport]);

  // Si cambia el tamaño de alguna página, corrige el scroll antes de que se vea el salto.
  const previousLayout = useRef<PageLayout>(null);
  const keepPosition = useEffectEvent((next: PageLayout) => {
    const element = ref.current;
    const previous = previousLayout.current;
    previousLayout.current = next;
    if (!element || !previous || !viewport) return;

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
