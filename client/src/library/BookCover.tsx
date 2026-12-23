import { useEffect, useState } from 'react';
import { fetchCover } from '../api/books';

/** `<img>` no manda el access token: la portada se pide aparte y se muestra desde un blob. */
export function BookCover({ bookId }: { bookId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;

    fetchCover(bookId, controller.signal).then(
      (cover) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(cover);
        setUrl(objectUrl);
      },
      () => {
        if (!controller.signal.aborted) setHasError(true);
      },
    );

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bookId]);

  return (
    <div className="book-shelf">
      <div className={hasError ? 'book-cover missing' : 'book-cover'}>
        {/* El título está al lado, así que la portada es decorativa. */}
        {url && !hasError && <img src={url} alt="" onError={() => setHasError(true)} />}
        {hasError && <span className="muted">Sin portada</span>}
      </div>
    </div>
  );
}
