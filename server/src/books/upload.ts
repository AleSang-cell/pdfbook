import { MAX_COVER_SIZE, MAX_PDF_SIZE } from '@pdfbook/shared';
import type { Request, RequestHandler } from 'express';
import multer, { MulterError } from 'multer';
import { rm } from 'node:fs/promises';
import { HttpError } from '../http-error';
import { isJpeg, isPdf } from './files';

const FILE_TYPES: Record<string, string> = { pdf: 'application/pdf', cover: 'image/jpeg' };

const invalidPdf = () => new HttpError(400, 'El archivo no es un PDF válido');
const invalidCover = () => new HttpError(400, 'La portada no es una imagen JPEG válida');
const tooLarge = (name: string, maxSize: number) =>
  new HttpError(413, `${name} supera el máximo de ${maxSize / 1024 / 1024} MB`);
const pdfTooLarge = () => tooLarge('El PDF', MAX_PDF_SIZE);
const coverTooLarge = () => tooLarge('La portada', MAX_COVER_SIZE);

/** Los errores de multer no traen `status`: sin esto, responderían 500. */
function toHttpError(error: unknown) {
  if (error instanceof HttpError) return error;
  if (error instanceof MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return error.field === 'cover' ? coverTooLarge() : pdfTooLarge();
  }
  // Un error del disco sí es un problema del servidor.
  if (error instanceof Error && 'syscall' in error) return error;
  return new HttpError(400, 'La subida no es válida');
}

/**
 * Recibe el PDF y la portada en `tempDir`. Si la subida falla o se corta, multer borra lo recibido.
 * Si termina bien, los archivos quedan a cargo de la ruta.
 */
export function createReceiveUpload(tempDir: string): RequestHandler {
  const receive = multer({
    storage: multer.diskStorage({ destination: tempDir }),
    // multer aplica un mismo tamaño a todos los archivos: el de la portada se revisa después.
    limits: { fileSize: MAX_PDF_SIZE, files: 2, fields: 10, fieldSize: 10 * 1024 },
    fileFilter(_req, file, callback) {
      if (file.mimetype === FILE_TYPES[file.fieldname]) callback(null, true);
      else callback(file.fieldname === 'cover' ? invalidCover() : invalidPdf());
    },
  }).fields([
    { name: 'pdf', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]);

  return (req, res, next) => {
    void receive(req, res, (error: unknown) => {
      if (error) next(toHttpError(error));
      else next();
    });
  };
}

function getFiles(req: Request) {
  const files = (req.files ?? {}) as Partial<Record<string, Express.Multer.File[]>>;
  return { pdf: files.pdf?.[0], cover: files.cover?.[0] };
}

/** Devuelve los archivos recibidos, después de revisar su contenido. */
export async function readUploadedFiles(req: Request) {
  const { pdf, cover } = getFiles(req);
  if (!pdf) throw new HttpError(400, 'Falta el PDF');
  if (!cover) throw new HttpError(400, 'Falta la portada');
  if (cover.size > MAX_COVER_SIZE) throw coverTooLarge();
  if (!(await isPdf(pdf.path))) throw invalidPdf();
  if (!(await isJpeg(cover.path))) throw invalidCover();
  return { pdf, cover };
}

/** Borra los temporales que no se hayan movido a su lugar definitivo. */
export async function discardUploadedFiles(req: Request) {
  const { pdf, cover } = getFiles(req);
  await Promise.all([pdf, cover].map((file) => file && rm(file.path, { force: true })));
}
