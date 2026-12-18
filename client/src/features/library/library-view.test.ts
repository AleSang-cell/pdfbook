import type { Tag } from "@pdfbook/shared";
import { describe, expect, it } from "vitest";
import { focusAfterRemoval, readingProgress, readTagFilter } from "./library-view";

describe("readingProgress", () => {
  it("si nunca se abrió (lastReadAt null), está sin empezar y sin barra", () => {
    expect(readingProgress({ lastReadAt: null, lastPage: 1, pageCount: 210 })).toEqual({
      started: false,
    });
  });

  it("si se abrió, da la página, la fracción y el texto", () => {
    expect(
      readingProgress({ lastReadAt: "2026-12-01T00:00:00.000Z", lastPage: 34, pageCount: 210 }),
    ).toEqual({
      started: true,
      page: 34,
      pageCount: 210,
      fraction: 34 / 210,
      label: "Pág. 34 de 210",
    });
  });

  it("en la última página la barra está completa", () => {
    const progress = readingProgress({
      lastReadAt: "2026-12-01T00:00:00.000Z",
      lastPage: 210,
      pageCount: 210,
    });
    expect(progress).toMatchObject({ fraction: 1, label: "Pág. 210 de 210" });
  });

  it("acota una página fuera de rango entre 1 y la cantidad de páginas", () => {
    const read = "2026-12-01T00:00:00.000Z";
    expect(readingProgress({ lastReadAt: read, lastPage: 500, pageCount: 210 })).toMatchObject({
      page: 210,
      fraction: 1,
    });
    expect(readingProgress({ lastReadAt: read, lastPage: 0, pageCount: 210 })).toMatchObject({
      page: 1,
    });
  });

  it("separa los miles como en es-AR", () => {
    expect(
      readingProgress({ lastReadAt: "2026-12-01T00:00:00.000Z", lastPage: 1234, pageCount: 2000 }),
    ).toMatchObject({ label: "Pág. 1.234 de 2.000" });
  });
});

describe("readTagFilter", () => {
  const novela: Tag = { id: "0190a000-0000-7000-8000-00000000000a", name: "Novela" };
  const tags = [novela];

  it("sin ?tag= se ven todos", () => {
    expect(readTagFilter(null, tags)).toEqual({ tagId: null, clean: false });
  });

  it("con el id de una etiqueta del usuario, filtra por ella", () => {
    expect(readTagFilter(novela.id, tags)).toEqual({ tagId: novela.id, clean: false });
  });

  it("acepta el id en mayúsculas y lo normaliza", () => {
    expect(readTagFilter(novela.id.toUpperCase(), tags)).toEqual({
      tagId: novela.id,
      clean: false,
    });
  });

  it("un id que no es de ninguna etiqueta del usuario se ignora y se limpia", () => {
    expect(readTagFilter("0190a000-0000-7000-8000-0000000000ff", tags)).toEqual({
      tagId: null,
      clean: true,
    });
  });

  it("algo que no es un UUID (o vacío) se ignora y se limpia, aunque no haya etiquetas cargadas", () => {
    expect(readTagFilter("novela", null)).toEqual({ tagId: null, clean: true });
    expect(readTagFilter("", tags)).toEqual({ tagId: null, clean: true });
  });

  it("mientras las etiquetas cargan, confía en un id con forma de UUID", () => {
    expect(readTagFilter(novela.id, null)).toEqual({ tagId: novela.id, clean: false });
  });
});

describe("focusAfterRemoval", () => {
  const ids = ["a", "b", "c"];

  it("pasa a la tarjeta siguiente", () => {
    expect(focusAfterRemoval(ids, "a")).toEqual({ kind: "book", bookId: "b" });
    expect(focusAfterRemoval(ids, "b")).toEqual({ kind: "book", bookId: "c" });
  });

  it("si era la última, a la anterior", () => {
    expect(focusAfterRemoval(ids, "c")).toEqual({ kind: "book", bookId: "b" });
  });

  it("si la grilla queda vacía, al botón Subir", () => {
    expect(focusAfterRemoval(["a"], "a")).toEqual({ kind: "upload" });
    expect(focusAfterRemoval([], "a")).toEqual({ kind: "upload" });
  });

  it("si el libro no estaba en la grilla, a la primera tarjeta", () => {
    expect(focusAfterRemoval(ids, "z")).toEqual({ kind: "book", bookId: "a" });
  });
});
