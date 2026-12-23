import type { Book } from '@pdfbook/shared';
import { useState } from 'react';
import { fetchBookRange } from '../api/books';
import { getErrorMessage } from '../api/client';
import type { PageSize } from '../pdf/page-size';
import { PdfDocument } from '../pdf/PdfDocument';
import { PageScroller } from './PageScroller';
import { ReaderBar } from './ReaderBar';
import { ReaderError } from './ReaderError';
import { useSaveProgress } from './useSaveProgress';

interface LoadedDocument {
  pageCount: number;
  firstPageSize: PageSize;
}

interface DownloadError {
  message: string;
  retry: () => void;
}

export function Reader({ book }: { book: Book }) {
  const [document, setDocument] = useState<LoadedDocument | null>(null);
  const [currentPage, setCurrentPage] = useState(book.progress?.lastPage ?? 1);
  const saveProgress = useSaveProgress(book.id);
  const [downloadError, setDownloadError] = useState<DownloadError | null>(null);
  const [hasError, setHasError] = useState(false);

  if (hasError) return <ReaderError message="El archivo no se puede leer. Puede estar dañado." />;

  return (
    <div className="reader">
      <ReaderBar
        title={book.title}
        currentPage={currentPage}
        pageCount={document?.pageCount ?? book.pageCount}
      />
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
            setDownloadError({ message: getErrorMessage(error), retry })
          }
          loading={<p className="loading">Abriendo el libro…</p>}
        >
          {document && (
            <PageScroller
              {...document}
              initialProgress={book.progress}
              onCurrentPageChange={setCurrentPage}
              onProgress={saveProgress}
            />
          )}
        </PdfDocument>
        {downloadError && (
          <div className="reader-alert" role="alert">
            <p>{downloadError.message}</p>
            <button
              className="button"
              type="button"
              onClick={() => {
                setDownloadError(null);
                downloadError.retry();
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
