import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import type { ApiError } from "@pdfbook/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../config/env.js";
import { clearUploads, makePdf, registerUser, TINY_WEBP, uploadBook } from "./helpers.js";

// Límites chicos solo en este archivo, para no generar archivos de 100 MB
vi.mock("@pdfbook/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@pdfbook/shared")>()),
  MAX_UPLOAD_BYTES: 4096,
  COVER_MAX_BYTES: 256,
}));

const tmpDir = () => path.join(env.UPLOADS_DIR, ".tmp");

beforeEach(async () => {
  await clearUploads();
});

/** WebP con la firma válida pero relleno hasta `size` bytes */
function bigWebp(size: number): Buffer {
  const buffer = Buffer.alloc(size);
  TINY_WEBP.copy(buffer);
  return buffer;
}

describe("límites de tamaño de POST /books", () => {
  it("un PDF más grande que MAX_UPLOAD_BYTES → 413 FILE_TOO_LARGE", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const pdf = Buffer.concat([makePdf(), Buffer.alloc(5000, 0x20)]);
    const res = await uploadBook(token, { file: pdf });

    expect(res.status).toBe(413);
    expect((res.body as ApiError).error.code).toBe("FILE_TOO_LARGE");
    expect(existsSync(tmpDir()) ? await readdir(tmpDir()) : []).toEqual([]);
  });

  it("una portada más grande que COVER_MAX_BYTES → 413 FILE_TOO_LARGE", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const res = await uploadBook(token, { cover: bigWebp(1000) });

    expect(res.status).toBe(413);
    expect((res.body as ApiError).error).toMatchObject({
      code: "FILE_TOO_LARGE",
      message: expect.stringContaining("portada"),
    });
    expect(await readdir(tmpDir())).toEqual([]);
  });

  it("debajo de los límites se acepta", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    expect((await uploadBook(token, { cover: bigWebp(200) })).status).toBe(201);
  });
});
