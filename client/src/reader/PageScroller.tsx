import type { ReadingProgress, ZoomMode } from '@pdfbook/shared';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import type { PageTarget } from '../pdf/destination';
import type { PageSize } from '../pdf/page-size';
import { PdfPage } from '../pdf/PdfDocument';
import type { Match } from './search-results';
import {
  BAR_HEIGHT,
  createPageLayout,
  findCurrentPage,
  findPagesBetween,
  findTargetAt,
  getPageLeft,
  getReadingProgress,
  getScrollTop,
  moveScroll,
  PAGE_GAP,
  type PageLayout,
  type PagePoint,
  type PageView,
} from './page-layout';

/** Lo que se busca queda debajo de la barra, no tapado por ella. */
const TARGET_MARGIN = BAR_HEIGHT + PAGE_GAP;

export interface PageScrollerHandle {
  goTo: (target: PageTarget) => void;
  /** Como `goTo`, pero no se mueve si ya está a la vista. */
  reveal: (target: PageTarget) => void;
  focus: () => void;
}

/** Un renglón más cerca que esto del borde se considera tapado. */
const REVEAL_MARGIN = 80;

function getPagePoint(page: number, event: MouseEvent): PagePoint {
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  return {
    page,
    x: ((event.clientX - left) / width) * 100,
    y: ((event.clientY - top) / height) * 100,
  };
}

interface PageScrollerProps {
  ref: Ref<PageScrollerHandle>;
  pageCount: number;
  firstPageSize: PageSize;
  zoom: ZoomMode;
  /** Lo que se busca, o vacío. */
  searchQuery: string;
  activeMatch: Match | null;
  /** Lo que va dibujado sobre cada página. */
  renderPageLayers: (page: number) => ReactNode;
  /** Lo que se ubica según las páginas, pero puede sobresalir de ellas. */
  renderOverlay: (view: PageView) => ReactNode;
  /** Clic en una página, salvo en un enlace o al terminar de seleccionar. */
  onPageClick: (point: PagePoint) => void;
  /** Si un clic ahí hace algo: cambia el cursor. */
  isClickable: (point: PagePoint) => boolean;
  /** Dónde empezar. Se usa la del primer render. */
  initialProgress: ReadingProgress | null;
  /**
   * Si está, se empieza ahí. Es una visita: hasta que la persona se mueva no se informa la posición,
   * para no perder por dónde iba la lectura.
   */
  initialVisit: PageTarget | null;
  onCurrentPageChange: (page: number) => void;
  /** Se llama al abrir, salvo en una visita, y en cada movimiento. */
  onProgress: (progress: ReadingProgress) => void;
  /** Lo que ocupa la barra de scroll del navegador, que depende del sistema. */
  onScrollbarWidth: (width: number) => void;
}

/** Lo anterior también se ve, si no es el principio de la página. */
function getRevealMargin({ offset }: PageTarget, viewportHeight: number) {
  return offset > 0 ? Math.round(viewportHeight / 3) : TARGET_MARGIN;
}

interface Destination {
  progress: ReadingProgress;
  margin: number;
  isVisit?: boolean;
}

interface Viewport {
  scrollTop: number;
  width: number;
  height: number;
}

/** Scroll continuo. Solo existen en el DOM las páginas visibles y las que están por aparecer. */
export function PageScroller({
  ref,
  pageCount,
  firstPageSize,
  zoom,
  searchQuery,
  activeMatch,
  renderPageLayers,
  renderOverlay,
  onPageClick,
  isClickable,
  initialProgress,
  initialVisit,
  onCurrentPageChange,
  onProgress,
  onScrollbarWidth,
}: PageScrollerProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  /** `null` hasta medir el espacio disponible. */
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [knownSizes, setKnownSizes] = useState<ReadonlyMap<number, PageSize>>(new Map());
  const [scrollbarWidth, setScrollbarWidth] = useState(0);

  const viewportWidth = viewport?.width;
  const viewportHeight = viewport?.height;
  const layout = useMemo(
    () =>
      viewportWidth === undefined || viewportHeight === undefined
        ? null
        : createPageLayout({
            pageCount,
            zoom,
            viewportWidth,
            viewportHeight,
            topInset: BAR_HEIGHT,
            knownSizes,
            estimatedSize: firstPageSize,
          }),
    [pageCount, zoom, viewportWidth, viewportHeight, knownSizes, firstPageSize],
  );

  /**
   * El lugar a retomar o al que se saltó, hasta que se scrollea. Las páginas de alrededor pueden
   * cambiar de tamaño al cargarse: mientras tanto se vuelve siempre a ese lugar.
   */
  const destination = useRef<Destination>(
    initialProgress && { progress: initialProgress, margin: 0 },
  );
  /** El último scroll que puso el lector, para distinguirlo del de la persona. */
  const ownScrollTop = useRef(0);

  const readViewport = useCallback(() => {
    const element = scrollerRef.current;
    if (!element) return;
    const { scrollTop, clientWidth, clientHeight } = element;
    if (Math.abs(scrollTop - ownScrollTop.current) > 1) destination.current = null;
    setViewport({ scrollTop, width: clientWidth, height: clientHeight });
    setScrollbarWidth(element.offsetWidth - clientWidth);
  }, []);

  // Calcula el lugar antes de renderizar, así no se cargan las primeras páginas para nada.
  const measureFirstTime = useEffectEvent((element: HTMLElement) => {
    const { clientWidth: width, clientHeight: height } = element;
    const firstLayout = createPageLayout({
      pageCount,
      zoom,
      viewportWidth: width,
      viewportHeight: height,
      topInset: BAR_HEIGHT,
      knownSizes,
      estimatedSize: firstPageSize,
    });
    if (initialVisit) {
      destination.current = {
        progress: { lastPage: initialVisit.page, lastPosition: initialVisit.offset },
        margin: getRevealMargin(initialVisit, height),
        isVisit: true,
      };
    }
    const start = destination.current;
    const scrollTop = start ? getScrollTop(firstLayout, start.progress, height, start.margin) : 0;
    setViewport({ scrollTop, width, height });
  });

  useLayoutEffect(() => {
    const element = scrollerRef.current;
    if (!element) return;
    // Para poder scrollear con el teclado sin hacer clic antes.
    element.focus({ preventScroll: true });
    const observer = new ResizeObserver(readViewport);
    observer.observe(element);
    measureFirstTime(element);
    return () => observer.disconnect();
  }, [readViewport]);

  const scrollToDestination = useCallback((pages: PageLayout) => {
    const element = scrollerRef.current;
    if (!element || !destination.current) return;
    const { progress, margin } = destination.current;
    element.scrollTop = getScrollTop(pages, progress, element.clientHeight, margin);
    // El navegador puede redondearlo.
    ownScrollTop.current = element.scrollTop;
    readViewport();
  }, [readViewport]);

  const goTo = useCallback(
    ({ page, offset }: PageTarget, margin: number) => {
      destination.current = { progress: { lastPage: page, lastPosition: offset }, margin };
      if (layout) scrollToDestination(layout);
    },
    [layout, scrollToDestination],
  );

  useImperativeHandle(
    ref,
    () => ({
      goTo: (target) => goTo(target, TARGET_MARGIN),
      reveal(target) {
        const element = scrollerRef.current;
        if (!element || !layout) return;
        const { clientHeight } = element;
        const y =
          layout.tops[target.page - 1]! +
          target.offset * layout.heights[target.page - 1]! -
          element.scrollTop;
        if (y > BAR_HEIGHT + REVEAL_MARGIN && y < clientHeight - REVEAL_MARGIN) return;
        goTo(target, getRevealMargin(target, clientHeight));
      },
      focus: () => scrollerRef.current?.focus({ preventScroll: true }),
    }),
    [layout, goTo],
  );

  // Si cambia el tamaño de alguna página, corrige el scroll antes de que se vea el salto.
  const previousLayout = useRef<PageLayout>(null);
  const keepPosition = useEffectEvent((next: PageLayout) => {
    const element = scrollerRef.current;
    const previous = previousLayout.current;
    previousLayout.current = next;
    if (!element || !viewport) return;

    if (previous && previous.zoom !== next.zoom) {
      // Al ajustar a la página entra entera, así que se muestra desde arriba. Si no, se conserva lo
      // que está justo debajo de la barra.
      const { page, offset } =
        next.zoom === 'page'
          ? { page: findCurrentPage(previous, viewport.scrollTop, viewport.height), offset: 0 }
          : findTargetAt(previous, viewport.scrollTop + TARGET_MARGIN);
      destination.current = {
        progress: { lastPage: page, lastPosition: offset },
        margin: TARGET_MARGIN,
        // Cambiar el zoom no es ponerse a leer ahí.
        isVisit: destination.current?.isVisit,
      };
    }
    if (destination.current) {
      scrollToDestination(next);
      return;
    }
    if (!previous) return;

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
    if (destination.current?.isVisit) return;
    // Al retomar se informa la posición guardada tal cual, para que no se corra al redondear.
    const resumed = destination.current?.margin === 0 ? destination.current.progress : null;
    onProgress(resumed ?? getReadingProgress(pages, scrollTop, height));
  });
  useEffect(() => {
    if (layout && viewport) notifyProgress(layout, viewport);
  }, [layout, viewport]);

  const notifyScrollbarWidth = useEffectEvent(onScrollbarWidth);
  useEffect(() => notifyScrollbarWidth(scrollbarWidth), [scrollbarWidth]);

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
      ref={scrollerRef}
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
            const width = layout.widths[page - 1]!;
            const height = layout.heights[page - 1]!;
            const left = getPageLeft(layout, page, viewport.width);
            return (
              <div
                key={page}
                className="page-slot"
                style={{ top: layout.tops[page - 1], left, width, height }}
                onClick={(event) => {
                  const isLink = event.target instanceof Element && event.target.closest('a');
                  if (isLink || !document.getSelection()?.isCollapsed) return;
                  onPageClick(getPagePoint(page, event));
                }}
                onMouseMove={(event) => {
                  const isOver = event.buttons === 0 && isClickable(getPagePoint(page, event));
                  event.currentTarget.toggleAttribute('data-clickable', isOver);
                }}
              >
                <PdfPage
                  pageNumber={page}
                  width={width}
                  height={height}
                  onSize={handleSize}
                  searchQuery={searchQuery}
                  activeMatch={activeMatch?.page === page ? activeMatch.index : null}
                />
                {renderPageLayers(page)}
              </div>
            );
          })}
          {renderOverlay({ layout, ...viewport })}
        </div>
      )}
    </div>
  );
}
