import type { Book, Settings } from '@pdfbook/shared';
import { useRef, useState, type CSSProperties } from 'react';
import { fetchBookRange } from '../api/books';
import { getErrorMessage } from '../api/client';
import { saveSettings } from '../api/settings';
import { PdfDocument, type OpenDocument } from '../pdf/PdfDocument';
import { OutlinePanel } from './OutlinePanel';
import { PageInput } from './PageInput';
import { PageScroller, type PageScrollerHandle } from './PageScroller';
import { ReaderBar } from './ReaderBar';
import { ReaderError } from './ReaderError';
import { useAutoHide } from './useAutoHide';
import { useSaveProgress } from './useSaveProgress';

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
  const [hasError, setHasError] = useState(false);
  const [isOutlineOpen, setIsOutlineOpen] = useState(false);
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  const scroller = useRef<PageScrollerHandle>(null);
  const bar = useRef<HTMLElement>(null);
  const lastMouse = useRef({ x: 0, y: 0 });
  const { isVisible, show } = useAutoHide(bar, !document || isOutlineOpen);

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

  function closeOutline() {
    setIsOutlineOpen(false);
    scroller.current?.focus();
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
        if (event.key === 'Escape' && isOutlineOpen) closeOutline();
      }}
    >
      <ReaderBar
        ref={bar}
        title={book.title}
        settings={settings}
        isVisible={isVisible}
        isOutlineOpen={isOutlineOpen}
        isLoading={!document}
        onChangeSettings={changeSettings}
        onMouseUse={() => scroller.current?.focus()}
        onToggleOutline={() => (isOutlineOpen ? closeOutline() : setIsOutlineOpen(true))}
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
            closeOutline();
            void goToDestination(destination);
          }}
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
              initialProgress={book.progress}
              onCurrentPageChange={setCurrentPage}
              onProgress={saveProgress}
              onScrollbarWidth={setScrollbarWidth}
            />
          )}
        </PdfDocument>
        {alert && (
          <div className="reader-alert" role="alert">
            <p>{alert.message}</p>
            <button
              className="button"
              type="button"
              onClick={() => {
                setAlert(null);
                alert.retry();
              }}
            >
              Reintentar
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
