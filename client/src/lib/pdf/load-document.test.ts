import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { describe, expect, it, vi } from "vitest";
import { PdfAnalysisError } from "./errors";
import { type PdfLoadingTask, toLoadError, withPdfDocument } from "./load-document";
import { openFixture } from "./test-utils";

/** Loading task falso: la promesa la controla el test */
function fakeTask(promise: Promise<PDFDocumentProxy>) {
  const destroy = vi.fn(() => Promise.resolve());
  const task: PdfLoadingTask = { promise, destroy };
  return { task, destroy };
}

const fakeDoc = { numPages: 3 } as unknown as PDFDocumentProxy;

/** Excepción con la forma de las de PDF.js (BaseException: un Error con su propio name) */
function pdfjsException(name: string, message: string) {
  const error = new Error(message);
  error.name = name;
  return error;
}

describe("toLoadError", () => {
  it("PasswordException → ENCRYPTED, con el mensaje para mostrar", () => {
    const error = toLoadError(pdfjsException("PasswordException", "No password given"));
    expect(error).toBeInstanceOf(PdfAnalysisError);
    expect(error.code).toBe("ENCRYPTED");
    expect(error.message).toBe("El PDF está protegido con contraseña y no se puede subir");
  });

  it("InvalidPDFException y cualquier otra cosa → CORRUPT", () => {
    expect(toLoadError(pdfjsException("InvalidPDFException", "Invalid PDF")).code).toBe("CORRUPT");
    expect(toLoadError(new TypeError("x")).code).toBe("CORRUPT");
    expect(toLoadError("texto suelto").code).toBe("CORRUPT");
    expect(toLoadError(undefined).code).toBe("CORRUPT");
  });

  it("guarda el error original como cause", () => {
    const original = pdfjsException("InvalidPDFException", "Invalid PDF");
    expect(toLoadError(original).cause).toBe(original);
  });
});

describe("withPdfDocument", () => {
  it("devuelve lo que calcula `work` y destruye la tarea", async () => {
    const { task, destroy } = fakeTask(Promise.resolve(fakeDoc));
    await expect(withPdfDocument(task, undefined, async (doc) => doc.numPages)).resolves.toBe(3);
    expect(destroy).toHaveBeenCalled();
  });

  it("si falla la carga por contraseña rechaza con ENCRYPTED y destruye", async () => {
    const { task, destroy } = fakeTask(
      Promise.reject(pdfjsException("PasswordException", "No password given")),
    );
    const use = vi.fn();
    await expect(withPdfDocument(task, undefined, use)).rejects.toMatchObject({
      code: "ENCRYPTED",
    });
    expect(use).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalled();
  });

  it("si falla `work`, propaga su error tal cual y destruye igual", async () => {
    const { task, destroy } = fakeTask(Promise.resolve(fakeDoc));
    const failure = new PdfAnalysisError("COVER_FAILED");
    await expect(withPdfDocument(task, undefined, () => Promise.reject(failure))).rejects.toBe(
      failure,
    );
    expect(destroy).toHaveBeenCalled();
  });

  it("con el signal ya abortado no espera la carga", async () => {
    const { task, destroy } = fakeTask(new Promise(() => undefined));
    const use = vi.fn();
    await expect(withPdfDocument(task, AbortSignal.abort(), use)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(use).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalled();
  });

  it("si se aborta durante la carga, destruye en el momento y rechaza con AbortError", async () => {
    let rejectLoading: (reason: Error) => void = () => undefined;
    const loading = new Promise<PDFDocumentProxy>((_resolve, reject) => (rejectLoading = reject));
    const { task, destroy } = fakeTask(loading);
    // Como PDF.js: destruir la tarea rechaza la carga pendiente
    destroy.mockImplementation(() => {
      rejectLoading(new Error("Loading aborted"));
      return Promise.resolve();
    });
    const controller = new AbortController();
    const result = withPdfDocument(task, controller.signal, async () => "listo");

    controller.abort();
    expect(destroy).toHaveBeenCalledTimes(1);
    await expect(result).rejects.toMatchObject({ name: "AbortError" });
  });

  it("si se aborta durante `work`, rechaza con AbortError aunque `work` termine bien", async () => {
    const { task, destroy } = fakeTask(Promise.resolve(fakeDoc));
    const controller = new AbortController();
    const result = withPdfDocument(task, controller.signal, async () => {
      controller.abort();
      return "listo";
    });
    await expect(result).rejects.toMatchObject({ name: "AbortError" });
    expect(destroy).toHaveBeenCalled();
  });

  it("un error de destroy no tapa el resultado", async () => {
    const { task, destroy } = fakeTask(Promise.resolve(fakeDoc));
    destroy.mockRejectedValue(new Error("worker ya cerrado"));
    await expect(withPdfDocument(task, undefined, async () => "ok")).resolves.toBe("ok");
  });

  it("un PDF con firma válida pero contenido basura (PDF.js real) → CORRUPT", async () => {
    const task = openFixture("corrupt.pdf");
    const use = vi.fn();
    await expect(
      withPdfDocument(task as unknown as PdfLoadingTask, undefined, use),
    ).rejects.toMatchObject({ code: "CORRUPT", message: "El PDF está dañado y no se puede abrir" });
    expect(use).not.toHaveBeenCalled();
  });
});

describe("versión de PDF.js", () => {
  // Tiene que haber una sola copia: el client fija pdfjs-dist en la misma versión exacta que react-pdf
  it("pdfjs-dist del client coincide con el que pide react-pdf", () => {
    const require = createRequire(import.meta.url);
    const readJson = (file: string) =>
      JSON.parse(readFileSync(require.resolve(file), "utf8")) as {
        version: string;
        dependencies: Record<string, string>;
      };
    const clientPkg = JSON.parse(
      readFileSync(new URL("../../../package.json", import.meta.url), "utf8"),
    ) as { dependencies: Record<string, string> };

    const pinnedByReactPdf = readJson("react-pdf/package.json").dependencies["pdfjs-dist"];
    expect(clientPkg.dependencies["pdfjs-dist"]).toBe(pinnedByReactPdf);
    expect(readJson("pdfjs-dist/package.json").version).toBe(pinnedByReactPdf);
  });
});
