import type { Book } from "@pdfbook/shared";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { ApiRequestError, isAbortError } from "../../lib/api";
import { listBooks } from "../../lib/books-api";
import { initialLibraryState, libraryReducer } from "./library-state";

/**
 * Libros de la biblioteca con el filtro tagId (null = todos). Si cambia el filtro o se
 * desmonta la página, el pedido en curso se cancela.
 * Si el access token venció, apiFetch lo renueva y reintenta; si no se puede, manda al login.
 */
export function useLibrary(tagId: string | null) {
  const [state, dispatch] = useReducer(libraryReducer, initialLibraryState);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    dispatch({ type: "load", tagId });
    listBooks({ tagId, signal: controller.signal }).then(
      (books) => dispatch({ type: "loaded", tagId, books }),
      (error: unknown) => {
        if (isAbortError(error)) return;
        dispatch({
          type: "failed",
          tagId,
          error:
            error instanceof ApiRequestError
              ? error.message
              : "No se pudo cargar tu biblioteca. Probá de nuevo",
        });
      },
    );
    return () => controller.abort();
  }, [tagId, attempt]);

  /**
   * Vuelve a pedir la lista. El estado pasa a "loading" en el mismo render (no recién en el
   * efecto): así nadie confunde la lista vieja con la nueva.
   */
  const reload = useCallback(() => {
    dispatch({ type: "load", tagId });
    setAttempt((n) => n + 1);
  }, [tagId]);

  const add = useCallback((book: Book) => dispatch({ type: "added", book }), []);
  const update = useCallback((book: Book) => dispatch({ type: "updated", book }), []);
  const remove = useCallback((bookId: string) => dispatch({ type: "removed", bookId }), []);

  return useMemo(
    () => ({ state, reload, add, update, remove }),
    [state, reload, add, update, remove],
  );
}

export type Library = ReturnType<typeof useLibrary>;
