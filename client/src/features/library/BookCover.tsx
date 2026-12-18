import { useEffect, useRef, useState } from "react";
import { coverInitial, loadCover, peekCover } from "../../lib/cover-cache";
import styles from "./library.module.css";

/** Cuánto antes de entrar en pantalla se pide la portada */
const PRELOAD_MARGIN = "300px 0px";

type BookCoverProps = {
  bookId: string;
  title: string;
  /** Pedirla enseguida, sin esperar a que entre en pantalla (ej. en el diálogo de edición) */
  eager?: boolean;
};

/**
 * Portada de un libro (decorativa: el título está al lado). Se pide recién cuando entra en
 * pantalla; mientras carga, o si falla, se ve la inicial del título sobre un fondo neutro.
 */
export function BookCover({ bookId, title, eager = false }: BookCoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState(() => peekCover(bookId));
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (url || !element) return;
    let active = true;
    const load = () => {
      loadCover(bookId).then(
        (loaded) => {
          if (active) setUrl(loaded);
        },
        // Sin portada: queda el placeholder
        () => undefined,
      );
    };

    if (eager || typeof IntersectionObserver === "undefined") {
      load();
      return () => {
        active = false;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        load();
      },
      { rootMargin: PRELOAD_MARGIN },
    );
    observer.observe(element);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [bookId, url, eager]);

  return (
    <div ref={ref} className={styles.cover}>
      {url && !broken ? (
        // Si la imagen no se puede decodificar, placeholder en vez del ícono de imagen rota
        <img src={url} alt="" className={styles.coverImage} onError={() => setBroken(true)} />
      ) : (
        <span className={styles.coverPlaceholder} aria-hidden="true">
          {coverInitial(title)}
        </span>
      )}
    </div>
  );
}
