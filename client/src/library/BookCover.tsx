import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchCover } from '../api/books';

/**
 * Al tocarla abre el libro. `<img>` no manda el access token: la portada se pide aparte y se muestra
 * desde un blob.
 */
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
      {/* Repite el enlace «Leer» de la tarjeta: con el teclado o un lector de pantalla alcanza ese. */}
      <Link
        className={hasError ? 'book-cover missing' : 'book-cover'}
        to={`/books/${bookId}`}
        draggable={false}
        tabIndex={-1}
        aria-hidden="true"
      >
        {url && !hasError && <img src={url} alt="" draggable={false} onError={() => setHasError(true)} />}
        {hasError && <span className="muted">Sin portada</span>}
      </Link>
    </div>
  );
}
