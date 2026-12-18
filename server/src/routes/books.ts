import { rm } from "node:fs/promises";
import { bookUpdateSchema, bookUploadMetaSchema, COVER_MAX_BYTES } from "@pdfbook/shared";
import { Router, type NextFunction, type Response } from "express";
import { isPdfFile, isWebpFile } from "../lib/file-type.js";
import { HttpError, notFound, validationError } from "../lib/http-error.js";
import { parseIdParam } from "../lib/ids.js";
import { getUserId, requireAuth } from "../middleware/require-auth.js";
import { fileTooLarge, uploadBookFiles } from "../middleware/upload.js";
import * as booksService from "../services/books.js";
import { resolveStoragePath } from "../services/storage.js";

export const booksRouter = Router();

booksRouter.use(requireAuth);

const invalidFileType = (message: string) => new HttpError(415, "INVALID_FILE_TYPE", message);

/** `meta` llega como texto dentro del multipart: JSON.parse y después el schema */
function parseMeta(raw: unknown) {
  if (typeof raw !== "string") {
    throw validationError({ meta: ["Faltan los datos del libro"] });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw validationError({ meta: ["Los datos del libro no son un JSON válido"] });
  }
  return bookUploadMetaSchema.parse(parsed);
}

function uploadedFile(req: Express.Request, field: "file" | "cover") {
  const files = req.files;
  if (!files || Array.isArray(files)) return undefined;
  return files[field]?.[0];
}

booksRouter.post("/", uploadBookFiles, async (req, res) => {
  const pdf = uploadedFile(req, "file");
  const cover = uploadedFile(req, "cover");
  try {
    const missing: Record<string, string[]> = {};
    if (!pdf) missing.file = ["Falta el PDF"];
    if (!cover) missing.cover = ["Falta la portada"];
    if (!pdf || !cover) throw validationError(missing);

    const meta = parseMeta((req.body as Record<string, unknown> | undefined)?.meta);

    if (cover.size > COVER_MAX_BYTES) throw fileTooLarge("cover", COVER_MAX_BYTES);
    if (!(await isPdfFile(pdf.path))) throw invalidFileType("El archivo no es un PDF");
    if (!(await isWebpFile(cover.path))) throw invalidFileType("La portada no es una imagen WebP");

    const book = await booksService.uploadBook(getUserId(req), meta, {
      pdfPath: pdf.path,
      coverPath: cover.path,
      pdfSize: pdf.size,
    });
    res.status(201).json(book);
  } finally {
    // Si se movieron a su lugar ya no existen y rm no hace nada
    await Promise.all(
      [pdf, cover].map((file) => (file ? rm(file.path, { force: true }) : undefined)),
    );
  }
});

booksRouter.get("/", async (req, res) => {
  const { tag } = req.query;
  if (tag !== undefined && typeof tag !== "string") {
    res.json([]);
    return;
  }
  res.json(await booksService.listBooks(getUserId(req), tag));
});

booksRouter.get("/:id", async (req, res) => {
  res.json(await booksService.getBook(getUserId(req), parseIdParam(req.params.id)));
});

booksRouter.patch("/:id", async (req, res) => {
  const bookId = parseIdParam(req.params.id);
  const input = bookUpdateSchema.parse(req.body);
  res.json(await booksService.updateBook(getUserId(req), bookId, input));
});

booksRouter.delete("/:id", async (req, res) => {
  await booksService.deleteBook(getUserId(req), parseIdParam(req.params.id));
  res.status(204).end();
});

const fileHeaders = {
  // private: solo el navegador del usuario puede guardarlo, nunca un proxy compartido
  "Cache-Control": "private, max-age=86400",
};

/**
 * Manda un archivo guardado. sendFile maneja Range (206/416), ETag, If-Range y Last-Modified.
 * Si la fila existe pero falta el archivo en disco, responde 404 y lo loguea.
 */
function sendStoredFile(
  res: Response,
  next: NextFunction,
  relativePath: string,
  headers: Record<string, string>,
) {
  res.sendFile(
    resolveStoragePath(relativePath),
    { headers: { ...fileHeaders, ...headers }, cacheControl: false, dotfiles: "deny" },
    (error?: Error & { code?: string; status?: number; headers?: Record<string, string> }) => {
      if (!error || res.headersSent) return;
      if (error.code === "ENOENT") {
        console.error(`Falta el archivo ${relativePath} en UPLOADS_DIR`);
        return next(notFound("No se encontró el archivo"));
      }
      // 416: send deja el Content-Range (bytes */tamaño) en error.headers
      if (error.status === 416 && error.headers) res.set(error.headers);
      next(error);
    },
  );
}

booksRouter.get("/:id/cover", async (req, res, next) => {
  const row = await booksService.getBookRow(getUserId(req), parseIdParam(req.params.id));
  sendStoredFile(res, next, row.coverPath, { "Content-Type": "image/webp" });
});

booksRouter.get("/:id/file", async (req, res, next) => {
  const row = await booksService.getBookRow(getUserId(req), parseIdParam(req.params.id));
  // Sin filename: el nombre original no se guarda
  sendStoredFile(res, next, row.filePath, {
    "Content-Type": "application/pdf",
    "Content-Disposition": "inline",
  });
});
