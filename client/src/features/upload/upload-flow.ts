import type { Book, BookUploadMeta } from "@pdfbook/shared";
import { ApiRequestError } from "../../lib/api";
import type { PdfAnalysis } from "../../lib/pdf";
import { emptyTagSelection, type TagSelection } from "./tag-selection";

/*
 * Flujo de subida de un libro, como un reducer puro:
 *
 *   idle → analyzing → form → uploading → done
 *   analyzing | uploading → error → (reintentar) analyzing | uploading
 *
 * Cada intento asíncrono (analizar o subir) lleva un runId: las acciones que llegan de un
 * intento viejo (cancelado o reemplazado) se ignoran.
 */

/** Lo que se edita en el formulario */
export type UploadDraft = {
  title: string;
  author: string;
  tags: TagSelection;
};

/** Un PDF ya analizado, con lo cargado en el formulario */
export type PreparedUpload = {
  file: File;
  analysis: PdfAnalysis;
  draft: UploadDraft;
};

export type FlowError = {
  /** Listo para mostrar */
  message: string;
  /** Si tiene sentido intentar de nuevo lo mismo (ej. sin conexión) */
  retryable: boolean;
  /** Con DUPLICATE_BOOK: el libro que ya está en la biblioteca (para resaltarlo en la 2.5) */
  duplicateBookId?: string;
};

export type UploadState =
  | { status: "idle" }
  | { status: "analyzing"; runId: number; file: File }
  | ({ status: "form"; runId: number } & PreparedUpload)
  | ({
      status: "uploading";
      runId: number;
      /** Validado con bookUploadMetaSchema; tagIds se completa al crear las etiquetas nuevas */
      meta: BookUploadMeta;
      /** 0 a 1 */
      progress: number;
    } & PreparedUpload)
  | { status: "done"; book: Book }
  | {
      status: "error";
      runId: number;
      file: File;
      error: FlowError;
      /** Solo si falló la subida: se reintenta sin volver a analizar */
      upload?: PreparedUpload & { meta: BookUploadMeta };
    };

export type UploadAction =
  | { type: "start"; runId: number; file: File }
  | { type: "analyzed"; runId: number; analysis: PdfAnalysis }
  | { type: "edit"; draft: Partial<UploadDraft> }
  | { type: "submit"; runId: number; meta: BookUploadMeta }
  | { type: "progress"; runId: number; fraction: number }
  | { type: "tagsResolved"; runId: number; tagIds: string[] }
  | { type: "uploaded"; runId: number; book: Book }
  | { type: "failed"; runId: number; error: FlowError }
  | { type: "retry"; runId: number }
  | { type: "backToForm" }
  | { type: "cancel" }
  | { type: "dismiss" };

export const initialUploadState: UploadState = { status: "idle" };

export function draftFromAnalysis(analysis: PdfAnalysis): UploadDraft {
  return {
    title: analysis.meta.title,
    author: analysis.meta.author ?? "",
    tags: emptyTagSelection,
  };
}

const prepared = ({ file, analysis, draft }: PreparedUpload): PreparedUpload => ({
  file,
  analysis,
  draft,
});

/** Se puede empezar con otro archivo (no hay nada en curso ni un formulario abierto) */
export const canStart = (state: UploadState) =>
  state.status === "idle" || state.status === "error" || state.status === "done";

/** El diálogo está abierto en estos estados */
export const isDialogOpen = (state: UploadState) =>
  state.status === "analyzing" ||
  state.status === "form" ||
  state.status === "uploading" ||
  state.status === "error";

const RUN_RESULTS = new Set<UploadAction["type"]>([
  "analyzed",
  "progress",
  "tagsResolved",
  "uploaded",
  "failed",
]);

const isRunResult = (action: UploadAction): action is UploadAction & { runId: number } =>
  RUN_RESULTS.has(action.type);

export function uploadReducer(state: UploadState, action: UploadAction): UploadState {
  // Resultados de un intento que ya no es el actual (start, submit y retry abren uno nuevo)
  if (isRunResult(action) && (!("runId" in state) || state.runId !== action.runId)) {
    return state;
  }

  switch (action.type) {
    case "start":
      if (!canStart(state)) return state;
      return { status: "analyzing", runId: action.runId, file: action.file };

    case "analyzed":
      if (state.status !== "analyzing") return state;
      return {
        status: "form",
        runId: state.runId,
        file: state.file,
        analysis: action.analysis,
        draft: draftFromAnalysis(action.analysis),
      };

    case "edit":
      if (state.status !== "form") return state;
      return { ...state, draft: { ...state.draft, ...action.draft } };

    case "submit":
      if (state.status !== "form") return state;
      return { ...state, status: "uploading", runId: action.runId, meta: action.meta, progress: 0 };

    case "progress":
      if (state.status !== "uploading") return state;
      return { ...state, progress: Math.min(1, Math.max(0, action.fraction)) };

    case "tagsResolved":
      if (state.status !== "uploading") return state;
      // Las nuevas ya existen: si hay que reintentar, no se vuelven a crear
      return {
        ...state,
        meta: { ...state.meta, tagIds: action.tagIds },
        draft: { ...state.draft, tags: { selectedIds: action.tagIds, newNames: [] } },
      };

    case "uploaded":
      if (state.status !== "uploading") return state;
      return { status: "done", book: action.book };

    case "failed":
      if (state.status === "analyzing") {
        return { status: "error", runId: state.runId, file: state.file, error: action.error };
      }
      if (state.status === "uploading") {
        return {
          status: "error",
          runId: state.runId,
          file: state.file,
          error: action.error,
          upload: { ...prepared(state), meta: state.meta },
        };
      }
      return state;

    case "retry":
      if (state.status !== "error" || !state.error.retryable) return state;
      if (state.upload) {
        return {
          status: "uploading",
          runId: action.runId,
          ...prepared(state.upload),
          meta: state.upload.meta,
          progress: 0,
        };
      }
      return { status: "analyzing", runId: action.runId, file: state.file };

    case "backToForm":
      if (state.status !== "error" || !state.upload) return state;
      return { status: "form", runId: state.runId, ...prepared(state.upload) };

    case "cancel":
      switch (state.status) {
        // Cancelar la subida vuelve al formulario con todo lo cargado
        case "uploading":
          return { status: "form", runId: state.runId, ...prepared(state) };
        case "idle":
          return state;
        default:
          return initialUploadState;
      }

    case "dismiss":
      return state.status === "done" ? initialUploadState : state;
  }
}

const UNEXPECTED_MESSAGE = "Ocurrió un error inesperado. Probá de nuevo más tarde";

/** Error de la subida (o de crear las etiquetas nuevas) → lo que se muestra */
export function describeUploadError(error: unknown): FlowError {
  if (!(error instanceof ApiRequestError)) {
    return { message: UNEXPECTED_MESSAGE, retryable: true };
  }
  const { status, error: apiError } = error;
  switch (apiError.code) {
    case "DUPLICATE_BOOK":
      return {
        message: "Este libro ya está en tu biblioteca",
        retryable: false,
        duplicateBookId: apiError.details.bookId,
      };
    case "FILE_TOO_LARGE":
    case "INVALID_FILE_TYPE":
      return { message: apiError.message, retryable: false };
    default:
      // Sin conexión, errores del server o demasiados pedidos: tiene sentido reintentar
      return {
        message: apiError.message,
        retryable: status === 0 || status === 429 || status >= 500,
      };
  }
}

/** Error al analizar el PDF → lo que se muestra */
export function describeAnalysisError(
  error: unknown,
  isPdfAnalysisError: (error: unknown) => error is Error & { code: string },
): FlowError {
  if (isPdfAnalysisError(error)) {
    // Los demás (muy grande, no es PDF, protegido, dañado) dan lo mismo al reintentar
    return { message: error.message, retryable: error.code === "COVER_FAILED" };
  }
  return { message: "No se pudo leer el PDF. Probá de nuevo", retryable: true };
}

export const isAbortError = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";
