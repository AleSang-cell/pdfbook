import type { PDFDocumentProxy } from "pdfjs-dist";
import { afterEach, describe, expect, it } from "vitest";
import { openFixture } from "./test-utils";
import { detectText, MIN_TEXT_CHARS, textSamplePages } from "./text-detection";

describe("textSamplePages", () => {
  it("toma las primeras 3 y 2 del medio, sin repetir", () => {
    expect(textSamplePages(1)).toEqual([1]);
    expect(textSamplePages(2)).toEqual([1, 2]);
    expect(textSamplePages(5)).toEqual([1, 2, 3, 4]);
    expect(textSamplePages(300)).toEqual([1, 2, 3, 150, 151]);
  });

  it("nunca pasa del total de páginas", () => {
    for (let pageCount = 1; pageCount <= 20; pageCount++) {
      const pages = textSamplePages(pageCount);
      expect(Math.max(...pages)).toBeLessThanOrEqual(pageCount);
      expect(new Set(pages).size).toBe(pages.length);
    }
  });
});

/** Documento falso: cada página devuelve el texto indicado */
function fakeDoc(pages: (string | Error)[]) {
  const requested: number[] = [];
  const doc = {
    numPages: pages.length,
    getPage: async (pageNumber: number) => {
      requested.push(pageNumber);
      const text = pages[pageNumber - 1];
      return {
        getTextContent: async () => {
          if (text instanceof Error) throw text;
          return { items: [{ str: text }, { type: "beginMarkedContent" }] };
        },
        cleanup: () => undefined,
      };
    },
  };
  return { doc: doc as unknown as PDFDocumentProxy, requested };
}

describe("detectText", () => {
  it("no cuenta espacios y corta apenas llega al umbral", async () => {
    const full = "x".repeat(MIN_TEXT_CHARS);
    const { doc, requested } = fakeDoc([full, full, full]);
    expect(await detectText(doc)).toBe(true);
    expect(requested).toEqual([1]);
  });

  it("suma entre páginas de la muestra", async () => {
    const half = `${"x ".repeat(MIN_TEXT_CHARS / 2)}\n\t`;
    expect(await detectText(fakeDoc([half, half]).doc)).toBe(true);
  });

  it("solo espacios o pocos caracteres → sin texto", async () => {
    expect(await detectText(fakeDoc(["   \n  ", "12", "Scanned by CamScanner"]).doc)).toBe(false);
  });

  it("una página que falla cuenta como vacía", async () => {
    const { doc } = fakeDoc([new Error("página rota"), "x".repeat(MIN_TEXT_CHARS)]);
    expect(await detectText(doc)).toBe(true);
  });

  describe("con PDF.js y fixtures", () => {
    let task: ReturnType<typeof openFixture> | undefined;
    const open = async (name: string) => {
      task = openFixture(name);
      return (await task.promise) as unknown as PDFDocumentProxy;
    };

    afterEach(async () => {
      await task?.destroy();
      task = undefined;
    });

    it("detecta texto aunque la tapa sea una imagen", async () => {
      expect(await detectText(await open("text-with-metadata.pdf"))).toBe(true);
    });

    it("detecta texto en un PDF sin metadatos", async () => {
      expect(await detectText(await open("text-no-metadata.pdf"))).toBe(true);
    });

    it("un PDF de solo imágenes no tiene texto", async () => {
      expect(await detectText(await open("image-only.pdf"))).toBe(false);
    });
  });
});
