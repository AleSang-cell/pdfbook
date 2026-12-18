import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";

// Solo minúsculas: así cada libro tiene una única ruta posible
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Carpeta de las subidas en curso: dentro de UPLOADS_DIR para quedar en el mismo disco */
export const uploadTmpDir = () => path.join(env.UPLOADS_DIR, ".tmp");

function assertUuid(value: string, name: string): void {
  if (!UUID.test(value)) {
    throw new Error(`${name} no es un UUID válido: ${JSON.stringify(value)}`);
  }
}

/** Rutas relativas a UPLOADS_DIR del PDF y la portada de un libro */
export function bookFilePaths(userId: string, bookId: string): { pdf: string; cover: string } {
  assertUuid(userId, "userId");
  assertUuid(bookId, "bookId");
  return {
    pdf: `${userId}/${bookId}.pdf`,
    cover: `${userId}/${bookId}.webp`,
  };
}

/** Ruta absoluta de un archivo guardado. Falla si la ruta sale de UPLOADS_DIR */
export function resolveStoragePath(relativePath: string): string {
  if (path.isAbsolute(relativePath)) {
    throw new Error(`La ruta tiene que ser relativa a UPLOADS_DIR: ${relativePath}`);
  }
  const absolute = path.resolve(env.UPLOADS_DIR, relativePath);
  const fromRoot = path.relative(env.UPLOADS_DIR, absolute);
  if (fromRoot === "" || fromRoot.startsWith("..") || path.isAbsolute(fromRoot)) {
    throw new Error(`La ruta sale de UPLOADS_DIR: ${relativePath}`);
  }
  return absolute;
}

function isExdev(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "EXDEV";
}

/**
 * Mueve un archivo (ruta absoluta, ej. el temporal de multer) a su lugar en UPLOADS_DIR.
 * rename es atómico; si el origen está en otro disco (EXDEV) copia a un temporal junto al
 * destino, lo renombra y borra el origen, así nunca queda un archivo a medio escribir
 * con el nombre final.
 */
export async function moveFile(sourcePath: string, relativePath: string): Promise<void> {
  const destination = resolveStoragePath(relativePath);
  await mkdir(path.dirname(destination), { recursive: true });
  try {
    await rename(sourcePath, destination);
    return;
  } catch (error) {
    if (!isExdev(error)) throw error;
  }

  const temp = `${destination}.${randomUUID()}.tmp`;
  try {
    await copyFile(sourcePath, temp);
    await rename(temp, destination);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
  await rm(sourcePath, { force: true });
}

/** Borra un archivo guardado; si no existe, no hace nada */
export async function deleteFile(relativePath: string): Promise<void> {
  await rm(resolveStoragePath(relativePath), { force: true });
}

/** Borra el PDF y la portada de un libro */
export async function deleteBookFiles(userId: string, bookId: string): Promise<void> {
  const { pdf, cover } = bookFilePaths(userId, bookId);
  await Promise.all([deleteFile(pdf), deleteFile(cover)]);
}

/** Vacía la carpeta de subidas en curso (al arrancar quedan restos de subidas cortadas) */
export async function clearUploadTmpDir(): Promise<void> {
  await rm(uploadTmpDir(), { recursive: true, force: true });
  await mkdir(uploadTmpDir(), { recursive: true });
}

/** SHA-256 en hex de un archivo, leyéndolo por partes (no lo carga entero en memoria) */
export async function hashFile(absolutePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(absolutePath)) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}
