import { AUTHOR_MAX, TITLE_MAX } from "@pdfbook/shared";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanAuthor,
  cleanTitle,
  FALLBACK_TITLE,
  normalizeSpaces,
  readMetadata,
  titleFromFileName,
  truncate,
} from "./metadata";
import { openFixture } from "./test-utils";

describe("cleanTitle", () => {
  it("saca el prefijo de Word y la extensión", () => {
    expect(cleanTitle("Microsoft Word - Tesis final.docx")).toBe("Tesis final");
    expect(cleanTitle("Microsoft PowerPoint - Clase 3.pptx")).toBe("Clase 3");
    expect(cleanTitle("microsoft word -Informe.doc")).toBe("Informe");
    expect(cleanTitle("Apunte.docx.pdf")).toBe("Apunte");
  });

  it("no toca un título normal", () => {
    expect(cleanTitle("El nombre de la rosa")).toBe("El nombre de la rosa");
    expect(cleanTitle("Node.js en acción")).toBe("Node.js en acción");
  });

  it("normaliza espacios raros", () => {
    expect(cleanTitle("  Cien\u00A0años\tde \n soledad\u200B ")).toBe("Cien años de soledad");
    expect(cleanTitle("Título\u0000con\u0007control")).toBe("Título con control");
  });

  it("descarta títulos basura", () => {
    for (const junk of [
      "untitled",
      "Untitled-1",
      "Sin título",
      "sin titulo 2",
      "Document",
      "Microsoft Word - Documento1",
      "12345",
      "---",
      "A",
      "1. a",
      "   ",
      "",
    ]) {
      expect(cleanTitle(junk), junk).toBeNull();
    }
    expect(cleanTitle(null)).toBeNull();
    expect(cleanTitle(undefined)).toBeNull();
  });

  it("acepta títulos cortos con al menos 2 letras", () => {
    expect(cleanTitle("C++")).toBeNull();
    expect(cleanTitle("Go")).toBe("Go");
    expect(cleanTitle("1984 ed")).toBe("1984 ed");
  });

  it("recorta los títulos largos a TITLE_MAX", () => {
    const title = cleanTitle(`${"palabra ".repeat(100)}final`);
    expect(title).not.toBeNull();
    expect(title!.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(title).toBe(title!.trim());
  });
});

describe("normalizeSpaces / truncate", () => {
  it("no parte un emoji al recortar", () => {
    const text = `${"a".repeat(TITLE_MAX - 1)}📚`;
    expect(truncate(text, TITLE_MAX)).toBe("a".repeat(TITLE_MAX - 1));
  });

  it("colapsa todos los tipos de espacio", () => {
    expect(normalizeSpaces("\u2003a\u2028b\uFEFFc  d\r\n")).toBe("a bc d");
  });
});

describe("titleFromFileName", () => {
  it("saca .pdf y pasa _ y - a espacios", () => {
    expect(titleFromFileName("Cien_anos-de-soledad.pdf")).toBe("Cien anos de soledad");
    expect(titleFromFileName("Apuntes__Fisica  I.PDF")).toBe("Apuntes Fisica I");
    expect(titleFromFileName("informe.final.pdf")).toBe("informe.final");
  });

  it("usa un título genérico si no queda nada", () => {
    expect(titleFromFileName("___.pdf")).toBe(FALLBACK_TITLE);
    expect(titleFromFileName(".pdf")).toBe(FALLBACK_TITLE);
  });

  it("recorta nombres larguísimos", () => {
    expect(titleFromFileName(`${"x".repeat(500)}.pdf`)).toHaveLength(TITLE_MAX);
  });
});

describe("cleanAuthor", () => {
  it("normaliza y devuelve null si está vacío", () => {
    expect(cleanAuthor("  Julio   Cortázar ")).toBe("Julio Cortázar");
    expect(cleanAuthor("   ")).toBeNull();
    expect(cleanAuthor("")).toBeNull();
    expect(cleanAuthor(null)).toBeNull();
  });

  it("une la lista de dc:creator", () => {
    expect(cleanAuthor(["Grace Hopper", " ", "Alan Turing"])).toBe("Grace Hopper, Alan Turing");
    expect(cleanAuthor([])).toBeNull();
  });

  it("recorta a AUTHOR_MAX", () => {
    expect(cleanAuthor("a".repeat(AUTHOR_MAX + 50))).toHaveLength(AUTHOR_MAX);
  });
});

describe("readMetadata (PDF.js con fixtures)", () => {
  let task: ReturnType<typeof openFixture> | undefined;
  const open = async (name: string) => {
    task = openFixture(name);
    return (await task.promise) as unknown as PDFDocumentProxy;
  };

  afterEach(async () => {
    await task?.destroy();
    task = undefined;
  });

  it("lee título y autor del diccionario Info", async () => {
    const doc = await open("text-with-metadata.pdf");
    expect(await readMetadata(doc, "archivo.pdf")).toEqual({
      title: "Introducción a la programación",
      author: "Ada Lovelace",
    });
  });

  it("sin metadatos usa el nombre del archivo y autor null", async () => {
    const doc = await open("text-no-metadata.pdf");
    expect(await readMetadata(doc, "apuntes_de-clase.pdf")).toEqual({
      title: "apuntes de clase",
      author: null,
    });
  });

  it("si no hay Info, usa dc:title y dc:creator del XMP", async () => {
    const doc = await open("text-xmp-only.pdf");
    expect(await readMetadata(doc, "archivo.pdf")).toEqual({
      title: "Informe anual",
      author: "Grace Hopper, Alan Turing",
    });
  });

  it("si getMetadata falla, no rompe: usa el nombre del archivo", async () => {
    const doc = { getMetadata: () => Promise.reject(new Error("XRef roto")) };
    expect(await readMetadata(doc as unknown as PDFDocumentProxy, "mi-libro.pdf")).toEqual({
      title: "mi libro",
      author: null,
    });
  });
});
