import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

// rename envuelto en un mock que por defecto hace lo real: un test simula EXDEV
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, rename: vi.fn(actual.rename) };
});

// UPLOADS_DIR temporal: hay que definirlo antes de importar storage (que lee config/env.ts)
const uploadsDir = await mkdtemp(path.join(tmpdir(), "pdfbook-uploads-"));
process.env.UPLOADS_DIR = uploadsDir;
const storage = await import("../services/storage.js");

afterAll(async () => {
  await rm(uploadsDir, { recursive: true, force: true });
});

const userId = randomUUID();
const bookId = randomUUID();

describe("bookFilePaths", () => {
  it("arma las rutas relativas del PDF y la portada", () => {
    expect(storage.bookFilePaths(userId, bookId)).toEqual({
      pdf: `${userId}/${bookId}.pdf`,
      cover: `${userId}/${bookId}.webp`,
    });
  });

  it.each([
    ["../etc", bookId],
    [userId, "../../passwd"],
    [userId, `${bookId}/x`],
    ["", bookId],
    [userId.toUpperCase(), bookId],
  ])("rechaza ids que no son UUID (%s, %s)", (user, book) => {
    expect(() => storage.bookFilePaths(user, book)).toThrow(/UUID/);
  });
});

describe("resolveStoragePath", () => {
  it("resuelve dentro de UPLOADS_DIR", () => {
    expect(storage.resolveStoragePath("a/b.pdf")).toBe(path.join(uploadsDir, "a", "b.pdf"));
  });

  it.each(["../afuera.pdf", "a/../../afuera.pdf", "/etc/passwd", "", ".", "a/.."])(
    "rechaza rutas que escapan de la carpeta (%s)",
    (relative) => {
      expect(() => storage.resolveStoragePath(relative)).toThrow();
    },
  );
});

/** Crea un archivo fuera de las rutas de libros, como los temporales de multer */
async function tempFile(content: string): Promise<string> {
  const file = path.join(uploadsDir, `${randomUUID()}.upload`);
  await writeFile(file, content);
  return file;
}

describe("moveFile / deleteFile", () => {
  it("mueve el archivo creando la carpeta del usuario y sin dejar temporales", async () => {
    const source = await tempFile("contenido del pdf");
    const { pdf } = storage.bookFilePaths(userId, bookId);
    await storage.moveFile(source, pdf);

    expect(await readFile(storage.resolveStoragePath(pdf), "utf8")).toBe("contenido del pdf");
    expect(existsSync(source)).toBe(false);
    expect(await readdir(path.join(uploadsDir, userId))).toEqual([`${bookId}.pdf`]);
  });

  it("reemplaza un archivo existente", async () => {
    const { cover } = storage.bookFilePaths(userId, bookId);
    await storage.moveFile(await tempFile("versión vieja"), cover);
    await storage.moveFile(await tempFile("versión nueva"), cover);
    expect(await readFile(storage.resolveStoragePath(cover), "utf8")).toBe("versión nueva");
  });

  it("si el origen está en otro disco (EXDEV) copia y borra el origen", async () => {
    const source = await tempFile("de otro disco");
    vi.mocked(rename).mockRejectedValueOnce(
      Object.assign(new Error("cross-device link not permitted"), { code: "EXDEV" }),
    );
    const relative = `${userId}/exdev.pdf`;
    await storage.moveFile(source, relative);

    expect(await readFile(storage.resolveStoragePath(relative), "utf8")).toBe("de otro disco");
    expect(existsSync(source)).toBe(false);
    const files = await readdir(path.join(uploadsDir, userId));
    expect(files.filter((file) => file.endsWith(".tmp"))).toEqual([]);
  });

  it("si falla no deja temporales", async () => {
    const relative = `${userId}/no-existe.pdf`;
    await expect(
      storage.moveFile(path.join(uploadsDir, "falta.upload"), relative),
    ).rejects.toThrow();
    const files = await readdir(path.join(uploadsDir, userId));
    expect(files.filter((file) => file.endsWith(".tmp"))).toEqual([]);
  });

  it("deleteFile es idempotente", async () => {
    const relative = `${userId}/borrar.pdf`;
    await storage.moveFile(await tempFile("x"), relative);
    await storage.deleteFile(relative);
    expect(existsSync(storage.resolveStoragePath(relative))).toBe(false);
    await expect(storage.deleteFile(relative)).resolves.toBeUndefined();
  });

  it("deleteBookFiles borra el PDF y la portada (y no falla si ya no están)", async () => {
    const otherBook = randomUUID();
    const { pdf, cover } = storage.bookFilePaths(userId, otherBook);
    await storage.moveFile(await tempFile("pdf"), pdf);
    await storage.moveFile(await tempFile("webp"), cover);

    await storage.deleteBookFiles(userId, otherBook);
    expect(existsSync(storage.resolveStoragePath(pdf))).toBe(false);
    expect(existsSync(storage.resolveStoragePath(cover))).toBe(false);
    await expect(storage.deleteBookFiles(userId, otherBook)).resolves.toBeUndefined();
  });

  it("clearUploadTmpDir vacía la carpeta .tmp y la deja creada", async () => {
    await mkdir(storage.uploadTmpDir(), { recursive: true });
    await writeFile(path.join(storage.uploadTmpDir(), "resto.upload"), "x");
    await storage.clearUploadTmpDir();
    expect(await readdir(storage.uploadTmpDir())).toEqual([]);
  });
});

describe("hashFile", () => {
  it("calcula el SHA-256 en hex", async () => {
    const file = path.join(uploadsDir, "abc.txt");
    await writeFile(file, "abc");
    expect(await storage.hashFile(file)).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("funciona con archivos más grandes que un bloque de lectura", async () => {
    const file = path.join(uploadsDir, "grande.bin");
    const content = Buffer.alloc(1024 * 1024 + 7, 0x61);
    await writeFile(file, content);
    const { createHash } = await import("node:crypto");
    expect(await storage.hashFile(file)).toBe(createHash("sha256").update(content).digest("hex"));
  });
});
