import type { Book, Settings } from '@pdfbook/shared';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from 'react';
import { getBookmarkedPages } from '../annotations/bookmarks';
import { useAnnotations } from '../annotations/useAnnotations';
import { fetchBookRange } from '../api/books';
import { getErrorMessage } from '../api/client';
import { saveSettings } from '../api/settings';
import { PdfDocument, type OpenDocument } from '../pdf/PdfDocument';
import { OutlinePanel } from './OutlinePanel';
import { PageInput } from './PageInput';
import { PageScroller, type PageScrollerHandle } from './PageScroller';
import { ReaderBar } from './ReaderBar';
import { ReaderError } from './ReaderError';
import { SearchBox } from './SearchBox';
import { getPlainKey, isFindShortcut, isTyping } from './shortcuts';
import { useAutoHide } from './useAutoHide';
import { useSaveProgress } from './useSaveProgress';
import { useSearch } from './useSearch';

interface ReaderAlert {
  message: string;
  retry: () => void;
}

interface ReaderProps {
  book: Book;
  /** Se usan los del primer render. */
  initialSettings: Settings;
}

export function Reader({ book, initialSettings }: ReaderProps) {
  const [settings, setSettings] = useState(initialSettings);
  const latestSettings = useRef(initialSettings);
  const [document, setDocument] = useState<OpenDocument | null>(null);
  const [currentPage, setCurrentPage] = useState(book.progress?.lastPage ?? 1);
  const saveProgress = useSaveProgress(book.id);
  const [alert, setAlert] = useState<ReaderAlert | null>(null);
  const {
    annotations,
    isLoaded: hasAnnotations,
    error: annotationsError,
    retry: retryAnnotations,
    toggleBookmark,
  } = useAnnotations(book.id);
  const bookmarkedPages = useMemo(() => getBookmarkedPages(annotations), [annotations]);
  const [hasError, setHasError] = useState(false);
  const [openPanel, setOpenPanel] = useState<'outline' | 'search' | null>(null);
  const isOutlineOpen = openPanel === 'outline';
  const isSearchOpen = openPanel === 'search';
  /** Se conserva al cerrar, para retomar la búsqueda. */
  const [searchText, setSearchText] = useState('');
  const [searchFocusRequest, setSearchFocusRequest] = useState(0);
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  const scroller = useRef<PageScrollerHandle>(null);
  const bar = useRef<HTMLElement>(null);
  const lastMouse = useRef({ x: 0, y: 0 });
  const { isVisible, show } = useAutoHide(bar, !document || openPanel !== null);
  const search = useSearch({
    document,
    text: isSearchOpen ? searchText : '',
    currentPage,
    onReveal: (target) => scroller.current?.reveal(target),
  });

  function openSearch() {
    setOpenPanel('search');
    setSearchFocusRequest((current) => current + 1);
  }

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!document) return;
    if (isFindShortcut(event)) {
      // El buscador del navegador solo vería las páginas que están en pantalla.
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.repeat || isTyping(event.target)) return;
    if (getPlainKey(event) === 'b' && hasAnnotations) {
      toggleBookmark(currentPage);
      // La cinta puede no estar a la vista: el botón muestra cómo quedó.
      show();
    }
  });
  const hasDocument = document !== null;
  useEffect(() => {
    if (!hasDocument) return;
    const handleKeyDown = (event: KeyboardEvent) => handleShortcut(event);
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasDocument]);

  function getSearchStatus() {
    if (search.query === '') return '';
    if (search.activeNumber !== null) {
      return `${search.activeNumber} de ${search.total}${search.isSearching ? '…' : ''}`;
    }
    if (search.isSearching) return 'Buscando…';
    return search.hasText ? 'Sin resultados' : 'Este PDF no tiene texto';
  }

  function goToPage(page: number) {
    scroller.current?.goTo({ page, offset: 0 });
    scroller.current?.focus();
  }

  async function goToDestination(destination: unknown) {
    try {
      const target = await document?.findTarget(destination);
      if (!target) return;
      scroller.current?.goTo(target);
      // El enlace desaparece junto con su página, y el teclado dejaría de scrollear.
      scroller.current?.focus();
    } catch (error) {
      // El PDF apunta a un lugar que no existe: no hay adónde ir.
      console.error(error);
    }
  }

  function changeSettings(change: Partial<Settings>) {
    const next = { ...settings, ...change };
    setSettings(next);
    latestSettings.current = next;
    save();
  }

  /** Siempre los últimos, también al reintentar. */
  function save() {
    saveSettings(latestSettings.current).catch((error: unknown) => {
      setAlert({
        message: `No guardamos tus ajustes. ${getErrorMessage(error)}`,
        retry: save,
      });
    });
  }

  function closePanel() {
    setOpenPanel(null);
    scroller.current?.focus();
  }

  const visibleAlert = alert ?? annotationsError;

  function handleAlertClick() {
    if (alert) {
      setAlert(null);
      alert.retry();
    } else {
      // Si no hay nada para reintentar, solo cierra el aviso.
      retryAnnotations();
    }
  }

  if (hasError) return <ReaderError message="El archivo no se puede leer. Puede estar dañado." />;

  return (
    <div
      className="reader"
      data-theme={settings.theme}
      style={{ '--scrollbar-width': `${scrollbarWidth}px` } as CSSProperties}
      onMouseMove={({ clientX: x, clientY: y, buttons }) => {
        // Al scrollear, el navegador avisa aunque el mouse esté quieto. Y al seleccionar texto, la
        // barra taparía los primeros renglones.
        const hasMoved = x !== lastMouse.current.x || y !== lastMouse.current.y;
        lastMouse.current = { x, y };
        if (hasMoved && buttons === 0) show();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && openPanel) closePanel();
      }}
    >
      <ReaderBar
        ref={bar}
        title={book.title}
        settings={settings}
        isVisible={isVisible}
        isOutlineOpen={isOutlineOpen}
        isSearchOpen={isSearchOpen}
        isBookmarked={bookmarkedPages.has(currentPage)}
        canBookmark={hasAnnotations}
        isLoading={!document}
        onChangeSettings={changeSettings}
        onMouseUse={() => scroller.current?.focus()}
        onToggleOutline={() => (isOutlineOpen ? closePanel() : setOpenPanel('outline'))}
        onToggleSearch={() => (isSearchOpen ? closePanel() : openSearch())}
        onToggleBookmark={() => toggleBookmark(currentPage)}
        onFocus={show}
      >
        <PageInput
          currentPage={currentPage}
          pageCount={document?.pageCount ?? book.pageCount}
          isDisabled={!document}
          onGoToPage={goToPage}
          onCancel={() => scroller.current?.focus()}
        />
      </ReaderBar>
      {document && isOutlineOpen && (
        <OutlinePanel
          loadOutline={document.loadOutline}
          onSelect={({ destination }) => {
            closePanel();
            void goToDestination(destination);
          }}
        />
      )}
      {isSearchOpen && (
        <SearchBox
          text={searchText}
          focusRequest={searchFocusRequest}
          status={getSearchStatus()}
          hasResults={search.total > 0}
          onChange={setSearchText}
          onStep={search.step}
          onClose={closePanel}
        />
      )}
      <main className="reader-content">
        <PdfDocument
          className="reader-document"
          fileSize={book.fileSize}
          loadRange={(begin, end, signal) => fetchBookRange(book.id, begin, end, signal)}
          onLoad={setDocument}
          onError={(error) => {
            console.error(error);
            setHasError(true);
          }}
          onDownloadError={(error, retry) =>
            setAlert({ message: getErrorMessage(error), retry })
          }
          onLinkClick={(destination) => void goToDestination(destination)}
          loading={<p className="loading">Abriendo el libro…</p>}
        >
          {document && (
            <PageScroller
              ref={scroller}
              pageCount={document.pageCount}
              firstPageSize={document.firstPageSize}
              zoom={settings.zoom}
              searchQuery={search.query}
              activeMatch={search.active}
              bookmarkedPages={bookmarkedPages}
              initialProgress={book.progress}
              onCurrentPageChange={setCurrentPage}
              onProgress={saveProgress}
              onScrollbarWidth={setScrollbarWidth}
            />
          )}
        </PdfDocument>
        {visibleAlert && (
          <div className="reader-alert" role="alert">
            <p>{visibleAlert.message}</p>
            <button
              className="button"
              type="button"
              onClick={handleAlertClick}
            >
              {alert || annotationsError?.canRetry ? 'Reintentar' : 'Cerrar'}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
