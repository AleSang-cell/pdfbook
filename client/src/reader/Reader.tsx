import type { Annotation, Book, HighlightColor, Settings } from '@pdfbook/shared';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from 'react';
import { getAnnotationTarget, NO_FILTER } from '../annotations/annotation-list';
import { AnnotationsPanel } from '../annotations/AnnotationsPanel';
import { getBookmarkedPages } from '../annotations/bookmarks';
import { downloadMarkdown } from '../annotations/download-file';
import { getExportFileName, toMarkdown } from '../annotations/export-markdown';
import { HighlightLayer } from '../annotations/HighlightLayer';
import { HighlightMenu } from '../annotations/HighlightMenu';
import { MarginNotes } from '../annotations/MarginNotes';
import { NoteEditor } from '../annotations/NoteEditor';
import { SelectionLayer } from '../annotations/SelectionLayer';
import { getDeletedMessage, getNoteAnchor } from '../annotations/notes';
import { UndoNotice } from '../annotations/UndoNotice';
import { useAnnotations } from '../annotations/useAnnotations';
import { useHighlighting } from '../annotations/useHighlighting';
import { fetchBookRange } from '../api/books';
import { getErrorMessage } from '../api/client';
import { saveLastColor, saveSettings } from '../api/settings';
import { PdfDocument, type OpenDocument } from '../pdf/PdfDocument';
import { OutlinePanel } from './OutlinePanel';
import { PageInput } from './PageInput';
import { PageScroller, type PageScrollerHandle } from './PageScroller';
import { ReaderBar } from './ReaderBar';
import { ReaderError } from './ReaderError';
import { SearchBox } from './SearchBox';
import { ShortcutsGuide } from './ShortcutsGuide';
import { getRectBox, getVisibleBox, type PageView } from './page-layout';
import { getPageStep, getPlainKey, isFindShortcut, isTyping } from './shortcuts';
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
  /** El que tiene el servidor o se está guardando. `null` si falló. */
  const savedColor = useRef<HighlightColor | null>(initialSettings.lastColor);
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
    addHighlight,
    saveNote,
    changeColor,
    remove: removeAnnotation,
    restore: restoreAnnotation,
  } = useAnnotations(book.id);
  const bookmarkedPages = useMemo(() => getBookmarkedPages(annotations), [annotations]);
  const content = useRef<HTMLElement>(null);
  const highlighting = useHighlighting({
    root: content,
    annotations,
    isEnabled: document !== null && book.hasText,
    lastColor: settings.lastColor,
    onLastColorChange: changeLastColor,
    onHighlight: addHighlight,
    onChangeColor: changeColor,
    onDelete: removeAnnotation,
    onSaveNote: saveNote,
    onRestore: restoreAnnotation,
  });
  const [hasError, setHasError] = useState(false);
  const [openPanel, setOpenPanel] = useState<'outline' | 'search' | 'shortcuts' | null>(null);
  const isOutlineOpen = openPanel === 'outline';
  const isSearchOpen = openPanel === 'search';
  const isShortcutsOpen = openPanel === 'shortcuts';
  /** Empuja la página en vez de taparla, así que puede estar abierto junto con los otros. */
  const [isAnnotationsOpen, setIsAnnotationsOpen] = useState(false);
  /** Se conserva al cerrar el panel. */
  const [annotationFilter, setAnnotationFilter] = useState(NO_FILTER);
  /** Se conserva al cerrar, para retomar la búsqueda. */
  const [searchText, setSearchText] = useState('');
  const [searchFocusRequest, setSearchFocusRequest] = useState(0);
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  const scroller = useRef<PageScrollerHandle>(null);
  const bar = useRef<HTMLElement>(null);
  const lastMouse = useRef({ x: 0, y: 0 });
  const { isVisible, show } = useAutoHide(bar, !document || openPanel !== null || isAnnotationsOpen);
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
    const step = getPageStep(event);
    if (step !== null) {
      event.preventDefault();
      scroller.current?.step(step);
      // El foco puede estar en un enlace de una página que desaparece.
      scroller.current?.focus();
      return;
    }
    const key = getPlainKey(event);
    if (key === 'h') highlighting.highlight();
    if (key === 'a') toggleAnnotations();
    if (key === '?') toggleShortcuts();
    if (key === 'n') {
      // Sin esto, la letra se escribiría en la nota.
      event.preventDefault();
      highlighting.startNote(currentPage);
    }
    if (key === 'b' && hasAnnotations) {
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

  function applySettings(change: Partial<Settings>) {
    const next = { ...latestSettings.current, ...change };
    setSettings(next);
    latestSettings.current = next;
  }

  function changeSettings(change: Partial<Settings>) {
    applySettings(change);
    save();
  }

  /** Si no se puede guardar no avisa, porque no interrumpe nada: prueba de nuevo al volver a subrayar. */
  function changeLastColor(lastColor: HighlightColor) {
    applySettings({ lastColor });
    if (savedColor.current === lastColor) return;
    savedColor.current = lastColor;
    saveLastColor(lastColor).catch((error: unknown) => {
      console.error(error);
      if (savedColor.current === lastColor) savedColor.current = null;
    });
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

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      setAlert({
        message: 'No pudimos copiar el texto.',
        retry: () => void copyText(text).catch(() => {}),
      });
      throw error;
    }
  }

  function toggleAnnotations() {
    setIsAnnotationsOpen(!isAnnotationsOpen);
    scroller.current?.focus();
  }

  function goToAnnotation(annotation: Annotation) {
    const target = getAnnotationTarget(annotation);
    if (annotation.type === 'highlight') scroller.current?.reveal(target);
    else scroller.current?.goTo(target);
    scroller.current?.focus();
    if (annotation.type !== 'bookmark') highlighting.open(annotation);
  }

  function exportAnnotations(list: readonly Annotation[]) {
    downloadMarkdown(getExportFileName(book.title), toMarkdown(book, list));
    scroller.current?.focus();
  }

  function closePanel() {
    setOpenPanel(null);
    scroller.current?.focus();
  }

  function toggleShortcuts() {
    if (isShortcutsOpen) closePanel();
    else setOpenPanel('shortcuts');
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

  function closeNote() {
    highlighting.closeNote();
    scroller.current?.focus();
  }

  function renderNoteEditor(view: PageView) {
    const { noted } = highlighting;
    if (!noted) return null;
    const { id, page } = noted;
    const { first, last } = getNoteAnchor(noted);
    return (
      <NoteEditor
        key={id}
        annotation={noted}
        first={getRectBox(view, page, first)}
        last={getRectBox(view, page, last)}
        view={getVisibleBox(view)}
        pageRight={getRectBox(view, page, { x: 0, y: 0, width: 100, height: 100 }).right}
        onSave={(text) => highlighting.saveNote(noted, text)}
        onClose={closeNote}
      />
    );
  }

  function renderMenu(view: PageView) {
    const { target } = highlighting;
    if (!target) return null;
    const { id, color: currentColor, text, first, last } = target;
    return (
      <HighlightMenu
        // Al pasar de un subrayado a otro, empieza de nuevo.
        key={id ?? 'selection'}
        first={getRectBox(view, first.page, first.rect)}
        last={getRectBox(view, last.page, last.rect)}
        view={getVisibleBox(view)}
        isNew={id === null}
        currentColor={currentColor}
        onPickColor={(color) => {
          if (id === null) highlighting.highlight(color);
          else highlighting.recolor(id, color);
          scroller.current?.focus();
        }}
        onNote={() => highlighting.startNote(currentPage)}
        onCopy={() => copyText(text)}
        onDelete={
          id === null
            ? undefined
            : () => {
                highlighting.remove(id);
                scroller.current?.focus();
              }
        }
      />
    );
  }

  if (hasError) return <ReaderError message="El archivo no se puede leer. Puede estar dañado." />;

  return (
    <div
      className="reader"
      data-theme={settings.theme}
      data-panel={isAnnotationsOpen || undefined}
      style={{ '--scrollbar-width': `${scrollbarWidth}px` } as CSSProperties}
      onMouseMove={({ clientX: x, clientY: y, buttons }) => {
        // Al scrollear, el navegador avisa aunque el mouse esté quieto. Y al seleccionar texto, la
        // barra taparía los primeros renglones.
        const hasMoved = x !== lastMouse.current.x || y !== lastMouse.current.y;
        lastMouse.current = { x, y };
        if (hasMoved && buttons === 0) show();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        if (highlighting.noted) {
          closeNote();
        } else if (highlighting.target) {
          highlighting.close();
          scroller.current?.focus();
        } else if (openPanel) {
          closePanel();
        } else if (isAnnotationsOpen) {
          toggleAnnotations();
        }
      }}
    >
      <ReaderBar
        ref={bar}
        title={book.title}
        settings={settings}
        isVisible={isVisible}
        isOutlineOpen={isOutlineOpen}
        isSearchOpen={isSearchOpen}
        isAnnotationsOpen={isAnnotationsOpen}
        isShortcutsOpen={isShortcutsOpen}
        isBookmarked={bookmarkedPages.has(currentPage)}
        canBookmark={hasAnnotations}
        isLoading={!document}
        onChangeSettings={changeSettings}
        onMouseUse={() => scroller.current?.focus()}
        onToggleOutline={() => (isOutlineOpen ? closePanel() : setOpenPanel('outline'))}
        onToggleSearch={() => (isSearchOpen ? closePanel() : openSearch())}
        onToggleBookmark={() => toggleBookmark(currentPage)}
        onToggleAnnotations={toggleAnnotations}
        onToggleShortcuts={toggleShortcuts}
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
      {isShortcutsOpen && <ShortcutsGuide onClose={closePanel} />}
      {document && isAnnotationsOpen && (
        <AnnotationsPanel
          annotations={annotations}
          isLoaded={hasAnnotations}
          filter={annotationFilter}
          onFilter={setAnnotationFilter}
          onSelect={goToAnnotation}
          onAddNote={() => highlighting.addPageNote(currentPage)}
          onExport={exportAnnotations}
        />
      )}
      <main ref={content} className="reader-content">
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
              searchQuery={search.query}
              activeMatch={search.active}
              renderPageLayers={(page) => (
                <>
                  <HighlightLayer highlights={highlighting.highlightsByPage.get(page)} />
                  <SelectionLayer />
                  {bookmarkedPages.has(page) && <div className="bookmark-ribbon" />}
                </>
              )}
              renderOverlay={(view) => (
                <>
                  <MarginNotes
                    view={view}
                    annotations={annotations}
                    openId={highlighting.noted?.id ?? null}
                    onOpen={highlighting.openNote}
                  />
                  {renderNoteEditor(view)}
                  {renderMenu(view)}
                </>
              )}
              onPageClick={highlighting.openAt}
              isClickable={highlighting.hasHighlightAt}
              initialProgress={book.progress}
              onCurrentPageChange={setCurrentPage}
              onProgress={saveProgress}
              onScrollbarWidth={setScrollbarWidth}
            />
          )}
        </PdfDocument>
        <div className="reader-alerts">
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
          {highlighting.deleted && (
            <UndoNotice
              // Si se borra otro, el tiempo empieza de nuevo.
              key={highlighting.deleted.id}
              message={getDeletedMessage(highlighting.deleted)}
              onUndo={() => {
                highlighting.undoRemove();
                scroller.current?.focus();
              }}
              onExpire={highlighting.forgetDeleted}
            />
          )}
        </div>
      </main>
    </div>
  );
}
