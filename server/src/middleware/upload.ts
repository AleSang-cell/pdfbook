import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { MAX_UPLOAD_BYTES } from "@pdfbook/shared";
import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { HttpError } from "../lib/http-error.js";
import { uploadTmpDir } from "../services/storage.js";

const MB = 1024 * 1024;

export const fileTooLarge = (field: string | undefined, maxBytes: number) =>
  new HttpError(
    413,
    "FILE_TOO_LARGE",
    field === "cover"
      ? `La portada puede pesar hasta ${maxBytes / MB} MB`
      : `El PDF puede pesar hasta ${maxBytes / MB} MB`,
  );

const storage = multer.diskStorage({
  // La carpeta se crea en cada subida: los tests la borran entre caso y caso
  destination: (_req, _file, callback) => {
    mkdir(uploadTmpDir(), { recursive: true }).then(
      () => callback(null, uploadTmpDir()),
      (error: Error) => callback(error, ""),
    );
  },
  // Nombre al azar: nunca se usa el nombre original
  filename: (_req, _file, callback) => callback(null, `${randomUUID()}.upload`),
});

const multerErrorMessages: Partial<Record<multer.ErrorCode, string>> = {
  LIMIT_UNEXPECTED_FILE: "Solo se aceptan los archivos file (PDF) y cover (portada)",
  LIMIT_FILE_COUNT: "Solo se acepta un PDF y una portada",
  LIMIT_FIELD_COUNT: "Solo se acepta el campo meta además de los archivos",
  LIMIT_PART_COUNT: "La solicitud tiene demasiadas partes",
  LIMIT_FIELD_VALUE: "Los datos del libro son demasiado largos",
};

/**
 * Recibe `file` (PDF) y `cover` (portada) a UPLOADS_DIR/.tmp y el campo de texto `meta`.
 * Multer borra los temporales si la subida falla; si llega al handler, los borra el handler.
 */
export function uploadBookFiles(req: Request, res: Response, next: NextFunction) {
  const upload = multer({
    storage,
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
      files: 2,
      fields: 1,
      parts: 3,
      fieldSize: 64 * 1024,
    },
  }).fields([
    { name: "file", maxCount: 1 },
    { name: "cover", maxCount: 1 },
  ]);

  upload(req, res, (error: unknown) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE")
        return next(fileTooLarge(error.field, MAX_UPLOAD_BYTES));
      const message = multerErrorMessages[error.code] ?? "La subida no es válida";
      return next(new HttpError(400, "BAD_REQUEST", message));
    }
    // Errores de busboy: multipart mal formado o cortado
    if (error instanceof Error && !("status" in error)) {
      return next(new HttpError(400, "BAD_REQUEST", "La subida no es válida"));
    }
    next(error);
  });
}
