import type { Book, BookUploadMeta } from "@pdfbook/shared";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { isAbortError } from "../../lib/api";
import { uploadBook } from "../../lib/books-api";
import { createTag, listTags } from "../../lib/tags-api";
import { resolveTagIds } from "../tags/tag-selection";
import { loadedTags, type TagsStore } from "../tags/use-tags";
import {
  canStart,
  describeAnalysisError,
  describeUploadError,
  initialUploadState,
  uploadReducer,
  type PreparedUpload,
  type UploadDraft,
} from "./upload-flow";

type PdfModule = typeof import("../../lib/pdf");

type UseUploadFlowOptions = {
  onUploaded: (book: Book) => void;
  /** Las etiquetas del usuario, compartidas con el resto de la biblioteca */
  tags: TagsStore;
};

/**
 * Efectos del flujo de subida (analizar, crear etiquetas, subir) alrededor del reducer puro
 * de upload-flow.ts.
 */
export function useUploadFlow({ onUploaded, tags }: UseUploadFlowOptions) {
  const [state, dispatch] = useReducer(uploadReducer, initialUploadState);
  /** Aviso que acompaña al formulario (ej. "de a un archivo por vez") */
  const [notice, setNotice] = useState<string | null>(null);
  const runIdRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  // Al salir de la página no queda nada corriendo
  useEffect(() => () => controllerRef.current?.abort(), []);

  // Avisa antes de cerrar o recargar la pestaña mientras se sube
  const uploading = state.status === "uploading";
  useEffect(() => {
    if (!uploading) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Para navegadores que todavía lo piden
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [uploading]);

  /** Cancela el intento anterior (si lo hay) y prepara uno nuevo */
  function nextRun() {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    runIdRef.current += 1;
    return { runId: runIdRef.current, signal: controller.signal };
  }

  /** Si no se pudieron cargar las etiquetas, se vuelve a intentar al abrir el formulario */
  function ensureTags() {
    if (tags.state.status === "error") tags.reload();
  }

  async function analyze(file: File, runId: number, signal: AbortSignal) {
    let pdf: PdfModule | null = null;
    try {
      // Import dinámico: PDF.js no entra en el bundle principal
      pdf = await import("../../lib/pdf");
      const analysis = await pdf.analyzePdf(file, { signal });
      dispatch({ type: "analyzed", runId, analysis });
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return;
      const PdfAnalysisError = pdf?.PdfAnalysisError;
      const isPdfAnalysisError = (e: unknown): e is InstanceType<PdfModule["PdfAnalysisError"]> =>
        PdfAnalysisError !== undefined && e instanceof PdfAnalysisError;
      dispatch({ type: "failed", runId, error: describeAnalysisError(error, isPdfAnalysisError) });
    }
  }

  async function upload(
    { file, analysis, draft, meta }: PreparedUpload & { meta: BookUploadMeta },
    runId: number,
    signal: AbortSignal,
  ) {
    try {
      // Las etiquetas nuevas se crean recién ahora, al confirmar
      const resolved = await resolveTagIds(draft.tags, loadedTags(tags.state), {
        createTag,
        listTags: () => listTags(),
      });
      // Las etiquetas creadas ya existen aunque después se cancele la subida
      tags.replace(resolved.tags);
      if (signal.aborted) return;
      dispatch({ type: "tagsResolved", runId, tagIds: resolved.tagIds });

      const book = await uploadBook({ ...meta, tagIds: resolved.tagIds }, file, analysis.cover, {
        signal,
        onProgress: (fraction) => dispatch({ type: "progress", runId, fraction }),
      });
      dispatch({ type: "uploaded", runId, book });
      onUploaded(book);
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return;
      dispatch({ type: "failed", runId, error: describeUploadError(error) });
    }
  }

  /** Empieza con un archivo nuevo. No hace nada si hay algo en curso */
  function start(file: File, startNotice?: string) {
    if (!canStart(state)) return;
    const { runId, signal } = nextRun();
    setNotice(startNotice ?? null);
    dispatch({ type: "start", runId, file });
    ensureTags();
    void analyze(file, runId, signal);
  }

  /** meta ya validado con bookUploadMetaSchema (sin tagIds) */
  function submit(meta: BookUploadMeta) {
    if (state.status !== "form") return;
    const { runId, signal } = nextRun();
    dispatch({ type: "submit", runId, meta });
    void upload(
      { file: state.file, analysis: state.analysis, draft: state.draft, meta },
      runId,
      signal,
    );
  }

  function retry() {
    if (state.status !== "error" || !state.error.retryable) return;
    const { runId, signal } = nextRun();
    dispatch({ type: "retry", runId });
    if (state.upload) {
      void upload(state.upload, runId, signal);
    } else {
      ensureTags();
      void analyze(state.file, runId, signal);
    }
  }

  /** Cancela lo que esté en curso: si está subiendo vuelve al formulario; si no, cierra */
  function cancel() {
    controllerRef.current?.abort();
    controllerRef.current = null;
    dispatch({ type: "cancel" });
  }

  // Estables entre renders (el aviso de "se agregó" ahora lo muestra la biblioteca con onUploaded)
  const edit = useCallback((draft: Partial<UploadDraft>) => dispatch({ type: "edit", draft }), []);
  const backToForm = useCallback(() => dispatch({ type: "backToForm" }), []);
  const dismiss = useCallback(() => dispatch({ type: "dismiss" }), []);

  return {
    state,
    tags: tags.state,
    notice,
    start,
    submit,
    retry,
    cancel,
    edit,
    backToForm,
    dismiss,
  };
}

export type UploadFlow = ReturnType<typeof useUploadFlow>;
