import type { Book, Tag } from "@pdfbook/shared";
import { describe, expect, it } from "vitest";
import {
  compareBooks,
  initialLibraryState,
  insertBook,
  libraryReducer,
  type LibraryAction,
  type LibraryState,
} from "./library-state";

const novela: Tag = { id: "0190a000-0000-7000-8000-00000000000a", name: "Novela" };
const ensayo: Tag = { id: "0190a000-0000-7000-8000-00000000000b", name: "Ensayo" };

function book(id: string, overrides: Partial<Book> = {}): Book {
  return {
    id,
    title: `Libro ${id}`,
    author: null,
    pageCount: 100,
    fileSize: 1000,
    hasText: true,
    lastPage: 1,
    lastPosition: 0,
    createdAt: "2026-12-01T00:00:00.000Z",
    lastReadAt: null,
    tags: [],
    ...overrides,
  };
}

const ids = (books: readonly Book[]) => books.map((b) => b.id);

const run = (state: LibraryState, ...actions: LibraryAction[]) =>
  actions.reduce(libraryReducer, state);

/** Biblioteca ya cargada con esos libros y ese filtro */
const ready = (books: Book[], tagId: string | null = null): LibraryState =>
  run(initialLibraryState, { type: "load", tagId }, { type: "loaded", tagId, books });

describe("compareBooks (mismo orden que GET /books)", () => {
  it("leídos primero, del más reciente al más viejo; los nunca leídos al final", () => {
    const books = [
      book("a", { lastReadAt: null, createdAt: "2026-12-10T00:00:00.000Z" }),
      book("b", { lastReadAt: "2026-12-05T00:00:00.000Z" }),
      book("c", { lastReadAt: "2026-12-07T00:00:00.000Z" }),
    ];
    expect(ids([...books].sort(compareBooks))).toEqual(["c", "b", "a"]);
  });

  it("con la misma lectura (o ninguna), el creado más recientemente primero", () => {
    const books = [
      book("a", { createdAt: "2026-12-01T00:00:00.000Z" }),
      book("b", { createdAt: "2026-12-03T00:00:00.000Z" }),
      book("c", { createdAt: "2026-12-02T00:00:00.000Z" }),
    ];
    expect(ids([...books].sort(compareBooks))).toEqual(["b", "c", "a"]);
  });

  it("si empatan las dos fechas, desempata por id descendente (UUIDv7)", () => {
    const books = [book("0190a000-0001"), book("0190a000-0003"), book("0190a000-0002")];
    expect(ids([...books].sort(compareBooks))).toEqual([
      "0190a000-0003",
      "0190a000-0002",
      "0190a000-0001",
    ]);
  });
});

describe("insertBook", () => {
  const list = [
    book("leido", { lastReadAt: "2026-12-05T00:00:00.000Z" }),
    book("nuevo", { createdAt: "2026-12-04T00:00:00.000Z" }),
    book("viejo", { createdAt: "2026-12-01T00:00:00.000Z" }),
  ];

  it("inserta un libro recién subido después de los leídos y antes de los más viejos", () => {
    const uploaded = book("subido", { createdAt: "2026-12-06T00:00:00.000Z" });
    expect(ids(insertBook(list, uploaded))).toEqual(["leido", "subido", "nuevo", "viejo"]);
  });

  it("al final si va último, y sin repetir si ya estaba", () => {
    const oldest = book("antiguo", { createdAt: "2026-11-01T00:00:00.000Z" });
    expect(ids(insertBook(list, oldest))).toEqual(["leido", "nuevo", "viejo", "antiguo"]);
    const renamed = { ...list[1]!, title: "Otro título" };
    const result = insertBook(list, renamed);
    expect(ids(result)).toEqual(["leido", "nuevo", "viejo"]);
    expect(result[1]!.title).toBe("Otro título");
  });

  it("no modifica la lista original", () => {
    const copy = [...list];
    insertBook(list, book("x"));
    expect(list).toEqual(copy);
  });
});

describe("libraryReducer", () => {
  describe("cargar", () => {
    it("load → loading sin libros; loaded → ready con los libros del server", () => {
      const loading = libraryReducer(initialLibraryState, { type: "load", tagId: null });
      expect(loading).toMatchObject({ status: "loading", tagId: null, books: [] });

      const books = [book("a"), book("b")];
      const loaded = libraryReducer(loading, { type: "loaded", tagId: null, books });
      expect(loaded).toMatchObject({ status: "ready", books, hasBooks: true });
    });

    it("sin filtro y sin libros, la biblioteca está vacía (hasBooks false)", () => {
      expect(ready([])).toMatchObject({ status: "ready", books: [], hasBooks: false });
    });

    it("con filtro y sin resultados, no se sabe si la biblioteca está vacía", () => {
      expect(ready([], novela.id).hasBooks).toBeNull();
      // Si ya se sabía que había libros, se mantiene
      const known = run(ready([book("a")]), { type: "load", tagId: novela.id });
      expect(run(known, { type: "loaded", tagId: novela.id, books: [] }).hasBooks).toBe(true);
    });

    it("ignora la respuesta de un filtro que ya no es el actual", () => {
      const state = run(
        initialLibraryState,
        { type: "load", tagId: null },
        { type: "load", tagId: novela.id },
      );
      expect(libraryReducer(state, { type: "loaded", tagId: null, books: [book("a")] })).toBe(
        state,
      );
      expect(libraryReducer(state, { type: "failed", tagId: null, error: "x" })).toBe(state);
    });

    it("failed → error con el mensaje; load lo vuelve a intentar", () => {
      const failed = run(
        initialLibraryState,
        { type: "load", tagId: null },
        { type: "failed", tagId: null, error: "Sin conexión" },
      );
      expect(failed).toMatchObject({ status: "error", error: "Sin conexión" });
      expect(libraryReducer(failed, { type: "load", tagId: null })).toMatchObject({
        status: "loading",
        error: null,
      });
    });

    it("load con el mismo filtro mientras ya carga no cambia nada", () => {
      const loading = libraryReducer(initialLibraryState, { type: "load", tagId: null });
      expect(libraryReducer(loading, { type: "load", tagId: null })).toBe(loading);
    });
  });

  describe("agregar", () => {
    it("inserta el libro en su lugar según el orden del server", () => {
      const state = ready([
        book("leido", { lastReadAt: "2026-12-05T00:00:00.000Z" }),
        book("viejo", { createdAt: "2026-11-01T00:00:00.000Z" }),
      ]);
      const uploaded = book("subido", { createdAt: "2026-12-10T00:00:00.000Z" });
      const next = libraryReducer(state, { type: "added", book: uploaded });
      expect(ids(next.books)).toEqual(["leido", "subido", "viejo"]);
    });

    it("el primer libro de una biblioteca vacía la deja con libros", () => {
      const next = libraryReducer(ready([]), { type: "added", book: book("a") });
      expect(next).toMatchObject({ books: [{ id: "a" }], hasBooks: true });
    });

    it("con filtro, solo entra si tiene la etiqueta", () => {
      const state = ready([], novela.id);
      const sinEtiqueta = libraryReducer(state, { type: "added", book: book("a") });
      expect(sinEtiqueta.books).toEqual([]);
      expect(sinEtiqueta.hasBooks).toBe(true);
      const conEtiqueta = libraryReducer(state, {
        type: "added",
        book: book("b", { tags: [novela] }),
      });
      expect(ids(conEtiqueta.books)).toEqual(["b"]);
    });
  });

  describe("actualizar", () => {
    it("reemplaza el libro y mantiene el orden", () => {
      const state = ready([book("a"), book("b")]);
      const next = libraryReducer(state, {
        type: "updated",
        book: book("b", { title: "Nuevo título" }),
      });
      expect(ids(next.books)).toEqual(["a", "b"]);
      expect(next.books[1]!.title).toBe("Nuevo título");
    });

    it("ignora un libro que no está en la grilla", () => {
      const state = ready([book("a")]);
      expect(libraryReducer(state, { type: "updated", book: book("z") })).toBe(state);
    });

    it("si le sacan la etiqueta del filtro activo, se va de la grilla", () => {
      const state = ready(
        [book("a", { tags: [novela] }), book("b", { tags: [novela] })],
        novela.id,
      );
      const next = libraryReducer(state, {
        type: "updated",
        book: book("a", { tags: [ensayo] }),
      });
      expect(ids(next.books)).toEqual(["b"]);
    });

    it("si mantiene la etiqueta del filtro, se queda", () => {
      const state = ready([book("a", { tags: [novela] })], novela.id);
      const next = libraryReducer(state, {
        type: "updated",
        book: book("a", { tags: [novela, ensayo] }),
      });
      expect(next.books[0]!.tags).toEqual([novela, ensayo]);
    });
  });

  describe("quitar", () => {
    it("saca el libro de la grilla", () => {
      const next = libraryReducer(ready([book("a"), book("b")]), {
        type: "removed",
        bookId: "a",
      });
      expect(ids(next.books)).toEqual(["b"]);
      expect(next.hasBooks).toBe(true);
    });

    it("sin filtro, quitar el último deja la biblioteca vacía", () => {
      const next = libraryReducer(ready([book("a")]), { type: "removed", bookId: "a" });
      expect(next).toMatchObject({ books: [], hasBooks: false });
    });

    it("con filtro, quitar el último no dice que la biblioteca esté vacía", () => {
      const state = run(
        ready([book("a", { tags: [novela] }), book("b")]),
        { type: "load", tagId: novela.id },
        { type: "loaded", tagId: novela.id, books: [book("a", { tags: [novela] })] },
      );
      const next = libraryReducer(state, { type: "removed", bookId: "a" });
      expect(next).toMatchObject({ books: [], hasBooks: true });
    });

    it("un id que no está (ej. ya se había quitado) no cambia nada", () => {
      const state = ready([book("a")]);
      expect(libraryReducer(state, { type: "removed", bookId: "z" })).toBe(state);
    });
  });
});
