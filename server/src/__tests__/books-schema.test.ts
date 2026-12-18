import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db/index.js";
import { books, bookTags, tags, users } from "../db/schema/index.js";

const HASH = "a".repeat(64);

async function createUser(email: string) {
  const [user] = await db
    .insert(users)
    .values({ name: "Usuaria", email, passwordHash: "hash" })
    .returning();
  return user!;
}

function bookValues(userId: string, overrides: Partial<typeof books.$inferInsert> = {}) {
  return {
    userId,
    title: "Libro",
    filePath: `${userId}/libro.pdf`,
    coverPath: `${userId}/libro.webp`,
    fileSize: 1234,
    pageCount: 10,
    fileHash: HASH,
    hasText: true,
    ...overrides,
  } satisfies typeof books.$inferInsert;
}

/** Código de error de PostgreSQL (drizzle envuelve el error de pg en `cause`) */
async function pgErrorCode(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    const err = error as { code?: string; cause?: { code?: string } };
    return err.cause?.code ?? err.code;
  }
  throw new Error("La consulta debería haber fallado");
}

const UNIQUE_VIOLATION = "23505";
const CHECK_VIOLATION = "23514";

describe("books", () => {
  it("aplica los valores por defecto", async () => {
    const user = await createUser("a@pdfbook.test");
    const [book] = await db.insert(books).values(bookValues(user.id)).returning();
    expect(book).toMatchObject({
      lastPage: 1,
      lastPosition: 0,
      author: null,
      lastReadAt: null,
      createdAt: expect.any(Date),
    });
  });

  it("no permite el mismo file_hash dos veces para un usuario", async () => {
    const user = await createUser("a@pdfbook.test");
    await db.insert(books).values(bookValues(user.id));
    expect(await pgErrorCode(db.insert(books).values(bookValues(user.id)))).toBe(UNIQUE_VIOLATION);
  });

  it("permite el mismo file_hash para otro usuario", async () => {
    const a = await createUser("a@pdfbook.test");
    const b = await createUser("b@pdfbook.test");
    await db.insert(books).values(bookValues(a.id));
    await expect(db.insert(books).values(bookValues(b.id))).resolves.toBeDefined();
  });

  it.each([
    ["page_count < 1", { pageCount: 0 }],
    ["file_size <= 0", { fileSize: 0 }],
    ["last_page < 1", { lastPage: 0 }],
    ["last_position < 0", { lastPosition: -0.1 }],
    ["last_position > 1", { lastPosition: 1.1 }],
    ["hash en mayúsculas", { fileHash: "A".repeat(64) }],
    ["hash corto", { fileHash: "a".repeat(63) }],
  ])("rechaza %s", async (_name, overrides) => {
    const user = await createUser("a@pdfbook.test");
    expect(await pgErrorCode(db.insert(books).values(bookValues(user.id, overrides)))).toBe(
      CHECK_VIOLATION,
    );
  });
});

describe("tags", () => {
  it("no permite dos etiquetas con el mismo nombre sin distinguir mayúsculas", async () => {
    const user = await createUser("a@pdfbook.test");
    await db.insert(tags).values({ userId: user.id, name: "Física" });
    expect(await pgErrorCode(db.insert(tags).values({ userId: user.id, name: "FÍSICA" }))).toBe(
      UNIQUE_VIOLATION,
    );
  });

  it("permite el mismo nombre para otro usuario", async () => {
    const a = await createUser("a@pdfbook.test");
    const b = await createUser("b@pdfbook.test");
    await db.insert(tags).values({ userId: a.id, name: "Física" });
    await expect(db.insert(tags).values({ userId: b.id, name: "física" })).resolves.toBeDefined();
  });

  it.each([
    ["vacío", ""],
    ["espacio al principio", " física"],
    ["espacio al final", "física "],
    ["más de 40 caracteres", "x".repeat(41)],
  ])("rechaza un nombre %s", async (_name, name) => {
    const user = await createUser("a@pdfbook.test");
    expect(await pgErrorCode(db.insert(tags).values({ userId: user.id, name }))).toBe(
      CHECK_VIOLATION,
    );
  });
});

describe("cascadas", () => {
  async function seed() {
    const user = await createUser("a@pdfbook.test");
    const [book] = await db.insert(books).values(bookValues(user.id)).returning();
    const [tag] = await db.insert(tags).values({ userId: user.id, name: "Física" }).returning();
    await db.insert(bookTags).values({ bookId: book!.id, tagId: tag!.id });
    return { user, book: book!, tag: tag! };
  }

  it("borrar el usuario borra sus libros, etiquetas y book_tags", async () => {
    const { user } = await seed();
    await db.delete(users).where(eq(users.id, user.id));
    expect(await db.select().from(books)).toEqual([]);
    expect(await db.select().from(tags)).toEqual([]);
    expect(await db.select().from(bookTags)).toEqual([]);
  });

  it("borrar un libro borra sus book_tags pero no las etiquetas", async () => {
    const { book } = await seed();
    await db.delete(books).where(eq(books.id, book.id));
    expect(await db.select().from(bookTags)).toEqual([]);
    expect(await db.select().from(tags)).toHaveLength(1);
  });

  it("borrar una etiqueta borra sus book_tags pero no el libro", async () => {
    const { tag } = await seed();
    await db.delete(tags).where(eq(tags.id, tag.id));
    expect(await db.select().from(bookTags)).toEqual([]);
    expect(await db.select().from(books)).toHaveLength(1);
  });
});
