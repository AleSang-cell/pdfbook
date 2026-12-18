import { existsSync } from "node:fs";
import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import type { ApiError, Book, Tag } from "@pdfbook/shared";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { env } from "../config/env.js";
import { db } from "../db/index.js";
import { books, bookTags } from "../db/schema/index.js";
import {
  api,
  bearer,
  clearUploads,
  makePdf,
  registerUser,
  TINY_WEBP,
  uploadBook,
  validMeta,
} from "./helpers.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MISSING_ID = "0193f2a0-0000-7000-8000-000000000000";

const tmpDir = () => path.join(env.UPLOADS_DIR, ".tmp");

async function tmpFiles(): Promise<string[]> {
  return existsSync(tmpDir()) ? readdir(tmpDir()) : [];
}

async function createTag(token: string, name: string): Promise<Tag> {
  const res = await api().post("/tags").set("Authorization", bearer(token)).send({ name });
  expect(res.status).toBe(201);
  return res.body as Tag;
}

async function uploadOk(token: string, options: Parameters<typeof uploadBook>[1] = {}) {
  const res = await uploadBook(token, options);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as Book;
}

const get = (url: string, token: string) => api().get(url).set("Authorization", bearer(token));

beforeEach(async () => {
  await clearUploads();
});

describe("POST /books", () => {
  it("sube el libro: 201 con el Book, archivos en disco y sin temporales", async () => {
    const { token, userId } = await registerUser("a@pdfbook.test");
    const tag = await createTag(token, "Cuentos");
    const pdf = makePdf();

    const res = await uploadBook(token, { file: pdf, meta: { ...validMeta, tagIds: [tag.id] } });

    expect(res.status).toBe(201);
    expect(res.body).toEqual<Book>({
      id: expect.stringMatching(UUID),
      title: "El Aleph",
      author: "Borges",
      pageCount: 1,
      fileSize: pdf.length,
      hasText: true,
      lastPage: 1,
      lastPosition: 0,
      createdAt: expect.any(String),
      lastReadAt: null,
      tags: [tag],
    });
    // Nada de rutas ni hash en la respuesta
    for (const key of ["filePath", "coverPath", "fileHash", "userId"]) {
      expect(res.body).not.toHaveProperty(key);
    }

    const bookId = (res.body as Book).id;
    const userDir = path.join(env.UPLOADS_DIR, userId);
    expect((await readdir(userDir)).sort()).toEqual([`${bookId}.pdf`, `${bookId}.webp`]);
    expect(await readFile(path.join(userDir, `${bookId}.pdf`))).toEqual(pdf);
    expect(await readFile(path.join(userDir, `${bookId}.webp`))).toEqual(TINY_WEBP);
    expect(await tmpFiles()).toEqual([]);

    const [row] = await db.select().from(books).where(eq(books.id, bookId));
    expect(row).toMatchObject({
      filePath: `${userId}/${bookId}.pdf`,
      coverPath: `${userId}/${bookId}.webp`,
      fileHash: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
  });

  it.each([
    ["meta inválida", { meta: { ...validMeta, title: "" } }, "title"],
    ["JSON roto", { meta: "{no es json" }, "meta"],
    ["sin meta", { meta: null }, "meta"],
    ["sin file", { file: null }, "file"],
    ["sin cover", { cover: null }, "cover"],
  ])("%s → 400 VALIDATION_ERROR", async (_name, options, field) => {
    const { token } = await registerUser("a@pdfbook.test");
    const res = await uploadBook(token, options);

    expect(res.status).toBe(400);
    expect((res.body as ApiError).error.code).toBe("VALIDATION_ERROR");
    expect((res.body as ApiError).error.details).toHaveProperty(field);
    expect(await tmpFiles()).toEqual([]);
  });

  it("un campo de archivo inesperado → 400", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const res = await uploadBook(token).attach("otro", TINY_WEBP, "otro.webp");
    expect(res.status).toBe(400);
    expect(await tmpFiles()).toEqual([]);
  });

  it("un PDF que no empieza con %PDF- → 415", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const res = await uploadBook(token, { file: Buffer.from("no soy un pdf, aunque diga que sí") });
    expect(res.status).toBe(415);
    expect((res.body as ApiError).error.code).toBe("INVALID_FILE_TYPE");
    expect(await tmpFiles()).toEqual([]);
  });

  it("una portada que no es WebP → 415", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
    const res = await uploadBook(token, { cover: png });
    expect(res.status).toBe(415);
    expect((res.body as ApiError).error.code).toBe("INVALID_FILE_TYPE");
    expect(await tmpFiles()).toEqual([]);
  });

  it("el mismo PDF dos veces → 409 con el bookId; con otro usuario → 201", async () => {
    const a = await registerUser("a@pdfbook.test");
    const b = await registerUser("b@pdfbook.test");
    const first = await uploadOk(a.token);

    const res = await uploadBook(a.token, { meta: { ...validMeta, title: "Otro título" } });
    expect(res.status).toBe(409);
    expect(res.body).toEqual<ApiError>({
      error: { code: "DUPLICATE_BOOK", message: expect.any(String), details: { bookId: first.id } },
    });
    expect(await tmpFiles()).toEqual([]);
    expect(await db.select().from(books)).toHaveLength(1);

    expect((await uploadBook(b.token)).status).toBe(201);
  });

  it("tagIds de otro usuario o inexistentes → 400", async () => {
    const a = await registerUser("a@pdfbook.test");
    const b = await registerUser("b@pdfbook.test");
    const tagOfB = await createTag(b.token, "Ajena");

    for (const tagIds of [[tagOfB.id], [MISSING_ID]]) {
      const res = await uploadBook(a.token, { meta: { ...validMeta, tagIds } });
      expect(res.status).toBe(400);
      expect((res.body as ApiError).error.details).toHaveProperty("tagIds");
    }
    expect(await db.select().from(books)).toHaveLength(0);
    expect(existsSync(path.join(env.UPLOADS_DIR, a.userId))).toBe(false);
    expect(await tmpFiles()).toEqual([]);
  });
});

describe("GET /books", () => {
  it("ordena por last_read_at desc (nulls al final) y después por created_at desc", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const first = await uploadOk(token, { file: makePdf("1"), meta: { ...validMeta, title: "1" } });
    const second = await uploadOk(token, {
      file: makePdf("2"),
      meta: { ...validMeta, title: "2" },
    });
    const third = await uploadOk(token, { file: makePdf("3"), meta: { ...validMeta, title: "3" } });
    const fourth = await uploadOk(token, {
      file: makePdf("4"),
      meta: { ...validMeta, title: "4" },
    });

    await db
      .update(books)
      .set({ lastReadAt: new Date("2026-01-01T00:00:00Z") })
      .where(eq(books.id, first.id));
    await db
      .update(books)
      .set({ lastReadAt: new Date("2026-02-01T00:00:00Z") })
      .where(eq(books.id, third.id));

    const res = await get("/books", token);
    expect(res.status).toBe(200);
    expect((res.body as Book[]).map((book) => book.id)).toEqual([
      third.id,
      first.id,
      fourth.id,
      second.id,
    ]);
  });

  it("filtra por etiqueta y trae las etiquetas de cada libro ordenadas por nombre", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const zeta = await createTag(token, "zeta");
    const alfa = await createTag(token, "Alfa");
    const tagged = await uploadOk(token, {
      file: makePdf("1"),
      meta: { ...validMeta, tagIds: [zeta.id, alfa.id] },
    });
    await uploadOk(token, { file: makePdf("2") });

    const all = (await get("/books", token)).body as Book[];
    expect(all).toHaveLength(2);
    expect(all.find((book) => book.id === tagged.id)?.tags).toEqual([alfa, zeta]);

    const filtered = await get(`/books?tag=${alfa.id}`, token);
    expect((filtered.body as Book[]).map((book) => book.id)).toEqual([tagged.id]);
  });

  it("con una etiqueta inválida, inexistente o ajena devuelve lista vacía", async () => {
    const a = await registerUser("a@pdfbook.test");
    const b = await registerUser("b@pdfbook.test");
    const tagOfB = await createTag(b.token, "Ajena");
    await uploadOk(a.token);

    for (const tag of ["no-es-uuid", MISSING_ID, tagOfB.id]) {
      const res = await get(`/books?tag=${tag}`, a.token);
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    }
  });

  it("solo devuelve los libros del usuario", async () => {
    const a = await registerUser("a@pdfbook.test");
    const b = await registerUser("b@pdfbook.test");
    await uploadOk(a.token);
    expect((await get("/books", b.token)).body).toEqual([]);
  });
});

describe("GET /books/:id", () => {
  it("devuelve el Book", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const book = await uploadOk(token);
    const res = await get(`/books/${book.id}`, token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(book);
  });

  it.each(["no-es-uuid", MISSING_ID])("id %s → 404", async (id) => {
    const { token } = await registerUser("a@pdfbook.test");
    const res = await get(`/books/${id}`, token);
    expect(res.status).toBe(404);
    expect((res.body as ApiError).error.code).toBe("NOT_FOUND");
  });
});

describe("PATCH /books/:id", () => {
  it("cambia título y autor", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const book = await uploadOk(token);
    const res = await api()
      .patch(`/books/${book.id}`)
      .set("Authorization", bearer(token))
      .send({ title: " Ficciones ", author: "" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...book, title: "Ficciones", author: null });
  });

  it("tagIds reemplaza el conjunto completo de etiquetas", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const [uno, dos, tres] = [
      await createTag(token, "uno"),
      await createTag(token, "dos"),
      await createTag(token, "tres"),
    ];
    const book = await uploadOk(token, { meta: { ...validMeta, tagIds: [uno!.id, dos!.id] } });

    const patch = (tagIds: string[]) =>
      api().patch(`/books/${book.id}`).set("Authorization", bearer(token)).send({ tagIds });

    const res = await patch([tres!.id, dos!.id]);
    expect(res.status).toBe(200);
    expect((res.body as Book).tags).toEqual([dos, tres]);
    expect(res.body).toMatchObject({ title: book.title, author: book.author });

    expect(((await patch([])).body as Book).tags).toEqual([]);
    expect(await db.select().from(bookTags)).toEqual([]);
  });

  it("etiquetas ajenas → 400 y no cambia nada", async () => {
    const a = await registerUser("a@pdfbook.test");
    const b = await registerUser("b@pdfbook.test");
    const mine = await createTag(a.token, "mía");
    const tagOfB = await createTag(b.token, "Ajena");
    const book = await uploadOk(a.token, { meta: { ...validMeta, tagIds: [mine.id] } });

    const res = await api()
      .patch(`/books/${book.id}`)
      .set("Authorization", bearer(a.token))
      .send({ title: "Nuevo", tagIds: [tagOfB.id] });
    expect(res.status).toBe(400);
    expect((await get(`/books/${book.id}`, a.token)).body).toEqual(book);
  });

  it("sin campos → 400", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const book = await uploadOk(token);
    const res = await api().patch(`/books/${book.id}`).set("Authorization", bearer(token)).send({});
    expect(res.status).toBe(400);
  });
});

describe("DELETE /books/:id", () => {
  it("borra la fila, sus book_tags y los archivos: 204 sin cuerpo", async () => {
    const { token, userId } = await registerUser("a@pdfbook.test");
    const tag = await createTag(token, "uno");
    const book = await uploadOk(token, { meta: { ...validMeta, tagIds: [tag.id] } });

    const res = await api().delete(`/books/${book.id}`).set("Authorization", bearer(token));
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect(await db.select().from(books)).toEqual([]);
    expect(await db.select().from(bookTags)).toEqual([]);
    expect(await readdir(path.join(env.UPLOADS_DIR, userId))).toEqual([]);

    expect((await get(`/books/${book.id}`, token)).status).toBe(404);
  });

  it("si los archivos ya no están, responde 204 igual", async () => {
    const { token, userId } = await registerUser("a@pdfbook.test");
    const book = await uploadOk(token);
    await rm(path.join(env.UPLOADS_DIR, userId), { recursive: true });
    const res = await api().delete(`/books/${book.id}`).set("Authorization", bearer(token));
    expect(res.status).toBe(204);
  });
});

describe("GET /books/:id/file y /cover", () => {
  it("sin Range → 200 con el PDF completo y Accept-Ranges", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const pdf = makePdf();
    const book = await uploadOk(token, { file: pdf });

    const res = await get(`/books/${book.id}/file`, token).responseType("blob");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.headers["accept-ranges"]).toBe("bytes");
    expect(res.headers["cache-control"]).toBe("private, max-age=86400");
    expect(res.headers["content-disposition"]).toBe("inline");
    expect(res.headers["etag"]).toBeDefined();
    expect(res.body).toEqual(pdf);
  });

  it("Range: bytes=0-99 → 206 con 100 bytes y Content-Range", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const pdf = makePdf();
    const book = await uploadOk(token, { file: pdf });

    const res = await get(`/books/${book.id}/file`, token)
      .set("Range", "bytes=0-99")
      .responseType("blob");
    expect(res.status).toBe(206);
    expect(res.headers["content-range"]).toBe(`bytes 0-99/${pdf.length}`);
    expect(res.body).toHaveLength(100);
    expect(res.body).toEqual(pdf.subarray(0, 100));
  });

  it("un rango fuera del archivo → 416", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const pdf = makePdf();
    const book = await uploadOk(token, { file: pdf });

    const res = await get(`/books/${book.id}/file`, token).set("Range", "bytes=100000-100099");
    expect(res.status).toBe(416);
    expect(res.headers["content-range"]).toBe(`bytes */${pdf.length}`);
  });

  it("la portada es image/webp con caché privada", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const book = await uploadOk(token);

    const res = await get(`/books/${book.id}/cover`, token).responseType("blob");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/webp");
    expect(res.headers["cache-control"]).toBe("private, max-age=86400");
    expect(res.body).toEqual(TINY_WEBP);
  });

  it("si falta el archivo en disco → 404", async () => {
    const { token, userId } = await registerUser("a@pdfbook.test");
    const book = await uploadOk(token);
    await rm(path.join(env.UPLOADS_DIR, userId), { recursive: true });

    for (const kind of ["file", "cover"]) {
      const res = await get(`/books/${book.id}/${kind}`, token);
      expect(res.status).toBe(404);
      expect((res.body as ApiError).error.code).toBe("NOT_FOUND");
    }
  });
});

describe("aislamiento entre usuarios", () => {
  it("B recibe 404 en todas las rutas de un libro de A", async () => {
    const a = await registerUser("a@pdfbook.test");
    const b = await registerUser("b@pdfbook.test");
    const book = await uploadOk(a.token);
    const auth = bearer(b.token);

    const responses = await Promise.all([
      api().get(`/books/${book.id}`).set("Authorization", auth),
      api().patch(`/books/${book.id}`).set("Authorization", auth).send({ title: "Mío" }),
      api().delete(`/books/${book.id}`).set("Authorization", auth),
      api().get(`/books/${book.id}/cover`).set("Authorization", auth),
      api().get(`/books/${book.id}/file`).set("Authorization", auth),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(404);
      expect((res.body as ApiError).error.code).toBe("NOT_FOUND");
    }
    // El libro de A sigue intacto
    expect((await get(`/books/${book.id}`, a.token)).body).toEqual(book);
  });

  it("un id que no es UUID → 404 en todas las rutas", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const auth = bearer(token);
    const responses = await Promise.all([
      api().get("/books/123").set("Authorization", auth),
      api().patch("/books/123").set("Authorization", auth).send({ title: "x" }),
      api().delete("/books/123").set("Authorization", auth),
      api().get("/books/123/cover").set("Authorization", auth),
      api().get("/books/123/file").set("Authorization", auth),
    ]);
    for (const res of responses) expect(res.status).toBe(404);
  });
});

describe("sin token", () => {
  it("todas las rutas de libros y etiquetas responden 401", async () => {
    const id = MISSING_ID;
    const responses = await Promise.all([
      api().get("/books"),
      api().post("/books").attach("file", makePdf(), "libro.pdf"),
      api().get(`/books/${id}`),
      api().patch(`/books/${id}`).send({ title: "x" }),
      api().delete(`/books/${id}`),
      api().get(`/books/${id}/cover`),
      api().get(`/books/${id}/file`),
      api().get("/tags"),
      api().post("/tags").send({ name: "x" }),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(401);
      expect((res.body as ApiError).error.code).toBe("UNAUTHORIZED");
    }
    // requireAuth corta antes de multer: no queda nada en .tmp
    expect(await tmpFiles()).toEqual([]);
  });
});
