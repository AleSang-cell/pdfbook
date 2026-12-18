import type { Book, BookUploadMeta } from "@pdfbook/shared";
import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../../lib/api";
import type { PdfAnalysis } from "../../lib/pdf";
import {
  canStart,
  describeAnalysisError,
  describeUploadError,
  initialUploadState,
  isDialogOpen,
  uploadReducer,
  type UploadAction,
  type UploadState,
} from "./upload-flow";

const file = new File(["%PDF-1.7"], "libro.pdf", { type: "application/pdf" });
const otherFile = new File(["%PDF-1.7"], "otro.pdf", { type: "application/pdf" });

const analysis: PdfAnalysis = {
  meta: { title: "El Aleph", author: "Borges", pageCount: 120, hasText: true, tagIds: [] },
  cover: new Blob(["webp"], { type: "image/webp" }),
};

const meta: BookUploadMeta = { title: "El Aleph", author: "Borges", pageCount: 120, hasText: true };

const book: Book = {
  id: "b1",
  title: "El Aleph",
  author: "Borges",
  pageCount: 120,
  fileSize: 8,
  hasText: true,
  lastPage: 1,
  lastPosition: 0,
  createdAt: "2026-12-18T00:00:00.000Z",
  lastReadAt: null,
  tags: [],
};

const networkError = { message: "No se pudo conectar con el servidor", retryable: true };

const run = (actions: UploadAction[], from: UploadState = initialUploadState) =>
  actions.reduce(uploadReducer, from);

const toForm: UploadAction[] = [
  { type: "start", runId: 1, file },
  { type: "analyzed", runId: 1, analysis },
];
const toUploading: UploadAction[] = [...toForm, { type: "submit", runId: 2, meta }];

describe("uploadReducer: camino feliz", () => {
  it("idle → analyzing → form con el título y autor propuestos", () => {
    const analyzing = run([{ type: "start", runId: 1, file }]);
    expect(analyzing).toEqual({ status: "analyzing", runId: 1, file });

    const form = uploadReducer(analyzing, { type: "analyzed", runId: 1, analysis });
    expect(form).toMatchObject({
      status: "form",
      file,
      analysis,
      draft: { title: "El Aleph", author: "Borges", tags: { selectedIds: [], newNames: [] } },
    });
  });

  it("sin autor en los metadatos, el campo empieza vacío", () => {
    const state = run([
      { type: "start", runId: 1, file },
      {
        type: "analyzed",
        runId: 1,
        analysis: { ...analysis, meta: { ...analysis.meta, author: null } },
      },
    ]);
    expect(state).toMatchObject({ status: "form", draft: { author: "" } });
  });

  it("form → uploading → done, con progreso entre 0 y 1", () => {
    let state = run([...toUploading, { type: "edit", draft: { title: "Otro" } }]);
    expect(state).toMatchObject({ status: "uploading", runId: 2, meta, progress: 0 });

    state = uploadReducer(state, { type: "progress", runId: 2, fraction: 0.4 });
    expect(state).toMatchObject({ progress: 0.4 });
    state = uploadReducer(state, { type: "progress", runId: 2, fraction: 1.3 });
    expect(state).toMatchObject({ progress: 1 });

    state = uploadReducer(state, { type: "uploaded", runId: 2, book });
    expect(state).toEqual({ status: "done", book });
    expect(uploadReducer(state, { type: "dismiss" })).toEqual(initialUploadState);
  });

  it("edit solo cambia el borrador en el formulario", () => {
    const state = run([...toForm, { type: "edit", draft: { title: "Ficciones" } }]);
    expect(state).toMatchObject({ draft: { title: "Ficciones", author: "Borges" } });
  });

  it("tagsResolved pasa las nuevas a elegidas (no se vuelven a crear al reintentar)", () => {
    const state = run([
      ...toForm,
      { type: "edit", draft: { tags: { selectedIds: ["t1"], newNames: ["Historia"] } } },
      { type: "submit", runId: 2, meta },
      { type: "tagsResolved", runId: 2, tagIds: ["t1", "t2"] },
    ]);
    expect(state).toMatchObject({
      status: "uploading",
      meta: { tagIds: ["t1", "t2"] },
      draft: { tags: { selectedIds: ["t1", "t2"], newNames: [] } },
    });
  });
});

describe("uploadReducer: transiciones inválidas", () => {
  it("no empieza otro archivo con un análisis, formulario o subida en curso", () => {
    for (const actions of [[toForm[0]!], toForm, toUploading]) {
      const state = run(actions);
      expect(canStart(state)).toBe(false);
      expect(uploadReducer(state, { type: "start", runId: 9, file: otherFile })).toBe(state);
    }
  });

  it("ignora acciones fuera de su estado", () => {
    expect(run([{ type: "analyzed", runId: 1, analysis }])).toEqual(initialUploadState);
    expect(run([{ type: "submit", runId: 1, meta }])).toEqual(initialUploadState);
    const form = run(toForm);
    expect(uploadReducer(form, { type: "uploaded", runId: 1, book })).toBe(form);
    expect(uploadReducer(form, { type: "retry", runId: 3 })).toBe(form);
  });

  it("ignora las acciones de un intento viejo", () => {
    // Se canceló el análisis 1 y se empezó otro: el resultado del 1 no cuenta
    const state = run([
      { type: "start", runId: 1, file },
      { type: "cancel" },
      { type: "start", runId: 2, file: otherFile },
      { type: "analyzed", runId: 1, analysis },
      { type: "failed", runId: 1, error: networkError },
    ]);
    expect(state).toEqual({ status: "analyzing", runId: 2, file: otherFile });

    const uploading = run(toUploading);
    expect(uploadReducer(uploading, { type: "progress", runId: 1, fraction: 0.5 })).toBe(uploading);
    expect(uploadReducer(uploading, { type: "uploaded", runId: 1, book })).toBe(uploading);
  });
});

describe("uploadReducer: errores y reintentos", () => {
  it("un error al analizar se reintenta analizando el mismo archivo", () => {
    let state = run([
      { type: "start", runId: 1, file },
      { type: "failed", runId: 1, error: networkError },
    ]);
    expect(state).toEqual({ status: "error", runId: 1, file, error: networkError });
    expect(isDialogOpen(state)).toBe(true);

    state = uploadReducer(state, { type: "retry", runId: 2 });
    expect(state).toEqual({ status: "analyzing", runId: 2, file });
  });

  it("un error al subir se reintenta sin volver a analizar, con lo cargado en el formulario", () => {
    let state = run([
      ...toForm,
      { type: "edit", draft: { title: "Ficciones", author: "" } },
      { type: "submit", runId: 2, meta: { ...meta, title: "Ficciones" } },
      { type: "progress", runId: 2, fraction: 0.7 },
      { type: "failed", runId: 2, error: networkError },
    ]);
    expect(state).toMatchObject({
      status: "error",
      upload: { analysis, draft: { title: "Ficciones", author: "" }, meta: { title: "Ficciones" } },
    });

    state = uploadReducer(state, { type: "retry", runId: 3 });
    expect(state).toMatchObject({
      status: "uploading",
      runId: 3,
      file,
      analysis,
      draft: { title: "Ficciones" },
      meta: { title: "Ficciones" },
      progress: 0,
    });
  });

  it("después de un error al subir se puede volver al formulario", () => {
    const state = run([...toUploading, { type: "failed", runId: 2, error: networkError }]);
    expect(uploadReducer(state, { type: "backToForm" })).toMatchObject({
      status: "form",
      analysis,
      draft: { title: "El Aleph" },
    });
  });

  it("un error que no se arregla reintentando no se reintenta", () => {
    const duplicate = { message: "Ya está", retryable: false, duplicateBookId: "b1" };
    const state = run([...toUploading, { type: "failed", runId: 2, error: duplicate }]);
    expect(uploadReducer(state, { type: "retry", runId: 3 })).toBe(state);
  });

  it("desde un error se puede elegir otro archivo", () => {
    const state = run([
      { type: "start", runId: 1, file },
      { type: "failed", runId: 1, error: networkError },
      { type: "start", runId: 2, file: otherFile },
    ]);
    expect(state).toEqual({ status: "analyzing", runId: 2, file: otherFile });
  });
});

describe("uploadReducer: cancelaciones", () => {
  it("cancelar el análisis, el formulario o un error cierra todo", () => {
    expect(run([toForm[0]!, { type: "cancel" }])).toEqual(initialUploadState);
    expect(run([...toForm, { type: "cancel" }])).toEqual(initialUploadState);
    expect(
      run([toForm[0]!, { type: "failed", runId: 1, error: networkError }, { type: "cancel" }]),
    ).toEqual(initialUploadState);
  });

  it("cancelar la subida vuelve al formulario con todo lo cargado", () => {
    const state = run([
      ...toForm,
      { type: "edit", draft: { title: "Ficciones" } },
      { type: "submit", runId: 2, meta },
      { type: "progress", runId: 2, fraction: 0.5 },
      { type: "cancel" },
    ]);
    expect(state).toMatchObject({ status: "form", analysis, draft: { title: "Ficciones" } });
    expect(state).not.toHaveProperty("progress");
    // Si el XHR cancelado llegara a responder, se ignora
    expect(uploadReducer(state, { type: "uploaded", runId: 2, book })).toBe(state);
  });
});

describe("describeUploadError", () => {
  const apiError = (status: number, error: ConstructorParameters<typeof ApiRequestError>[1]) =>
    new ApiRequestError(status, error);

  it("DUPLICATE_BOOK: mensaje propio y el id del libro existente", () => {
    expect(
      describeUploadError(
        apiError(409, { code: "DUPLICATE_BOOK", message: "x", details: { bookId: "b1" } }),
      ),
    ).toEqual({
      message: "Este libro ya está en tu biblioteca",
      retryable: false,
      duplicateBookId: "b1",
    });
  });

  it("413 y 415: el mensaje del server, sin reintento", () => {
    expect(
      describeUploadError(apiError(413, { code: "FILE_TOO_LARGE", message: "Muy grande" })),
    ).toEqual({ message: "Muy grande", retryable: false });
    expect(
      describeUploadError(apiError(415, { code: "INVALID_FILE_TYPE", message: "No es PDF" })),
    ).toEqual({ message: "No es PDF", retryable: false });
  });

  it("sin conexión o error del server: se puede reintentar", () => {
    expect(
      describeUploadError(apiError(0, { code: "NETWORK_ERROR", message: "Sin conexión" })),
    ).toEqual({ message: "Sin conexión", retryable: true });
    expect(describeUploadError(apiError(500, { code: "INTERNAL_ERROR", message: "Ups" }))).toEqual({
      message: "Ups",
      retryable: true,
    });
    expect(describeUploadError(new Error("raro"))).toMatchObject({ retryable: true });
  });
});

describe("describeAnalysisError", () => {
  class FakePdfError extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  }
  const isPdfError = (e: unknown): e is FakePdfError => e instanceof FakePdfError;

  it("muestra el mensaje del PdfAnalysisError tal cual", () => {
    expect(
      describeAnalysisError(new FakePdfError("ENCRYPTED", "Está protegido"), isPdfError),
    ).toEqual({ message: "Está protegido", retryable: false });
    expect(
      describeAnalysisError(new FakePdfError("COVER_FAILED", "Sin portada"), isPdfError),
    ).toEqual({ message: "Sin portada", retryable: true });
  });

  it("otros errores: mensaje genérico con reintento", () => {
    expect(describeAnalysisError(new Error("chunk"), isPdfError)).toMatchObject({
      retryable: true,
    });
  });
});
