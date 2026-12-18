import { MAX_UPLOAD_BYTES } from "@pdfbook/shared";
import { describe, expect, it } from "vitest";
import { PdfAnalysisError } from "./errors";
import { checkFile, checkFileSize, hasPdfSignature } from "./file-checks";

const bytes = (text: string) => new TextEncoder().encode(text);

const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.catch((error: unknown) => error);
  expect(error).toBeInstanceOf(PdfAnalysisError);
  return (error as PdfAnalysisError).code;
};

describe("checkFileSize", () => {
  it("acepta hasta MAX_UPLOAD_BYTES inclusive", () => {
    expect(() => checkFileSize(1)).not.toThrow();
    expect(() => checkFileSize(MAX_UPLOAD_BYTES)).not.toThrow();
  });

  it("rechaza un byte de más con TOO_LARGE", () => {
    expect(() => checkFileSize(MAX_UPLOAD_BYTES + 1)).toThrow(
      expect.objectContaining({ code: "TOO_LARGE", message: "El PDF puede pesar hasta 100 MB" }),
    );
  });

  it("rechaza un archivo vacío con NOT_A_PDF", () => {
    expect(() => checkFileSize(0)).toThrow(expect.objectContaining({ code: "NOT_A_PDF" }));
  });
});

describe("hasPdfSignature", () => {
  it("reconoce la firma %PDF-", () => {
    expect(hasPdfSignature(bytes("%PDF-"))).toBe(true);
    expect(hasPdfSignature(bytes("%PDF-1.7\n%âãÏÓ"))).toBe(true);
  });

  it("rechaza otras firmas o archivos más cortos", () => {
    expect(hasPdfSignature(bytes("%PDF"))).toBe(false);
    expect(hasPdfSignature(bytes("%pdf-1.4"))).toBe(false);
    expect(hasPdfSignature(bytes(" %PDF-1.4"))).toBe(false);
    expect(hasPdfSignature(bytes("PK\u0003\u0004"))).toBe(false);
    expect(hasPdfSignature(new Uint8Array())).toBe(false);
  });
});

describe("checkFile", () => {
  it("deja pasar un archivo con la firma de PDF", async () => {
    await expect(checkFile(new File(["%PDF-1.7 ..."], "libro.pdf"))).resolves.toBeUndefined();
  });

  it("rechaza con NOT_A_PDF un archivo vacío o que no es PDF, aunque se llame .pdf", async () => {
    expect(await codeOf(checkFile(new File([], "vacio.pdf")))).toBe("NOT_A_PDF");
    expect(await codeOf(checkFile(new File(["<html>"], "libro.pdf")))).toBe("NOT_A_PDF");
  });

  it("chequea el tamaño antes de leer el contenido", async () => {
    const huge = new Blob(["%PDF-"]);
    Object.defineProperty(huge, "size", { value: MAX_UPLOAD_BYTES + 1 });
    expect(await codeOf(checkFile(huge))).toBe("TOO_LARGE");
  });

  it("usa el mismo mensaje que el server para NOT_A_PDF", async () => {
    await expect(checkFile(new File(["hola"], "x.pdf"))).rejects.toThrow("El archivo no es un PDF");
  });
});
