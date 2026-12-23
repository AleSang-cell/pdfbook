import { createHash } from 'node:crypto';
import { createReadStream, mkdirSync, rmSync } from 'node:fs';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';

/** Rutas relativas a la carpeta de archivos: son las que se guardan en la base. */
export interface BookPaths {
  filePath: string;
  coverPath: string;
}

// Como los lectores de PDF, acepta que el encabezado no esté justo al principio.
const PDF_HEADER_RANGE = 1024;
const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);
const JPEG_END = Buffer.from([0xff, 0xd9]);

async function readPart(path: string, getStart: (size: number) => number, length: number) {
  const file = await open(path);
  try {
    const { size } = await file.stat();
    const { buffer, bytesRead } = await file.read({
      buffer: Buffer.alloc(length),
      position: Math.max(0, getStart(size)),
    });
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

export async function isPdf(path: string) {
  return (await readPart(path, () => 0, PDF_HEADER_RANGE)).includes('%PDF-');
}

export async function isJpeg(path: string) {
  const start = await readPart(path, () => 0, JPEG_START.length);
  const end = await readPart(path, (size) => size - JPEG_END.length, JPEG_END.length);
  return start.equals(JPEG_START) && end.equals(JPEG_END);
}

export async function hashFile(path: string) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

export function createBookFiles(uploadsDir: string) {
  // Dentro de la misma carpeta, para que mover un archivo a su lugar sea solo renombrarlo.
  const tempDir = join(uploadsDir, 'tmp');
  // Si el servidor se cerró durante una subida, pudo quedar un archivo a medias.
  rmSync(tempDir, { recursive: true, force: true });
  mkdirSync(tempDir, { recursive: true });

  async function remove({ filePath, coverPath }: BookPaths) {
    await Promise.all(
      [filePath, coverPath].map((path) => rm(join(uploadsDir, path), { force: true })),
    );
  }

  return {
    uploadsDir,
    tempDir,
    remove,

    getPaths(userId: string, bookId: string): BookPaths {
      return { filePath: `${userId}/${bookId}.pdf`, coverPath: `${userId}/${bookId}.jpg` };
    },

    /** Mueve los archivos temporales a su lugar. Si falla, hay que llamar a `remove`. */
    async store(temp: { pdf: string; cover: string }, paths: BookPaths) {
      await mkdir(join(uploadsDir, dirname(paths.filePath)), { recursive: true });
      await rename(temp.pdf, join(uploadsDir, paths.filePath));
      await rename(temp.cover, join(uploadsDir, paths.coverPath));
    },
  };
}

export type BookFiles = ReturnType<typeof createBookFiles>;
