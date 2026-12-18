import type { Tag } from "@pdfbook/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isAbortError } from "../../lib/api";
import { listTags } from "../../lib/tags-api";
import { sortTags } from "./tag-selection";

export type TagsState =
  { status: "loading" } | { status: "ready"; tags: Tag[] } | { status: "error" };

/**
 * Etiquetas del usuario (GET /tags), compartidas por la barra de filtros, la subida y la
 * edición: las que se crean en un lugar aparecen en los demás sin recargar.
 */
export function useTags() {
  const [state, setState] = useState<TagsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listTags({ signal: controller.signal }).then(
      (tags) => setState({ status: "ready", tags: sortTags(tags) }),
      (error: unknown) => {
        if (!isAbortError(error)) setState({ status: "error" });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  /** Vuelve a pedir la lista. Si ya había una, se sigue mostrando mientras tanto */
  const reload = useCallback(() => {
    setState((current) => (current.status === "ready" ? current : { status: "loading" }));
    setAttempt((n) => n + 1);
  }, []);

  /** Reemplaza la lista (ej. después de crear etiquetas nuevas) */
  const replace = useCallback((tags: readonly Tag[]) => {
    setState({ status: "ready", tags: sortTags(tags) });
  }, []);

  return useMemo(() => ({ state, reload, replace }), [state, reload, replace]);
}

export type TagsStore = ReturnType<typeof useTags>;

/** Las etiquetas cargadas, o una lista vacía si todavía no están */
export const loadedTags = (state: TagsState): Tag[] => (state.status === "ready" ? state.tags : []);
