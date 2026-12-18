import { open } from "node:fs/promises";

/** Primeros `length` bytes de un archivo (menos si es más corto) */
async function readStart(absolutePath: string, length: number): Promise<Buffer> {
  const file = await open(absolutePath, "r");
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await file.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

// Se mira el contenido y no el mimetype, que lo manda el cliente y puede ser cualquier cosa

/** Empieza con la firma "%PDF-" */
export async function isPdfFile(absolutePath: string): Promise<boolean> {
  const start = await readStart(absolutePath, 5);
  return start.toString("latin1") === "%PDF-";
}

/** Contenedor RIFF de tipo WEBP: "RIFF" + 4 bytes de tamaño + "WEBP" */
export async function isWebpFile(absolutePath: string): Promise<boolean> {
  const start = await readStart(absolutePath, 12);
  return (
    start.length === 12 &&
    start.toString("latin1", 0, 4) === "RIFF" &&
    start.toString("latin1", 8, 12) === "WEBP"
  );
}
