import {
  AUTHOR_MAX,
  bookUpdateSchema,
  bookUploadMetaSchema,
  createTagSchema,
  TAG_NAME_MAX,
  TITLE_MAX,
} from "@pdfbook/shared";
import { describe, expect, it } from "vitest";

// Los schemas de zod viven en shared, que no tiene Vitest: se prueban acá
const TAG_A = "0193f2a0-0000-7000-8000-000000000001";
const TAG_B = "0193f2a0-0000-7000-8000-000000000002";

const validMeta = { title: "  El Aleph ", pageCount: 120, hasText: true };

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe("bookUploadMetaSchema", () => {
  it("acepta lo mínimo y recorta el título", () => {
    expect(bookUploadMetaSchema.parse(validMeta)).toEqual({
      title: "El Aleph",
      pageCount: 120,
      hasText: true,
    });
  });

  it("acepta autor y etiquetas; autor vacío o null queda null", () => {
    expect(
      bookUploadMetaSchema.parse({ ...validMeta, author: " Borges ", tagIds: [TAG_A, TAG_B] }),
    ).toMatchObject({ author: "Borges", tagIds: [TAG_A, TAG_B] });
    expect(bookUploadMetaSchema.parse({ ...validMeta, author: "   " }).author).toBeNull();
    expect(bookUploadMetaSchema.parse({ ...validMeta, author: null }).author).toBeNull();
  });

  it.each([
    ["título vacío", { title: "   " }, "El título es obligatorio"],
    ["título largo", { title: "x".repeat(TITLE_MAX + 1) }, `hasta ${TITLE_MAX}`],
    ["autor largo", { author: "x".repeat(AUTHOR_MAX + 1) }, `hasta ${AUTHOR_MAX}`],
    ["0 páginas", { pageCount: 0 }, "al menos una página"],
    ["páginas no enteras", { pageCount: 1.5 }, "número entero"],
    ["hasText faltante", { hasText: undefined }, "tiene texto"],
    ["etiqueta inválida", { tagIds: ["no-uuid"] }, "La etiqueta no es válida"],
    ["etiquetas repetidas", { tagIds: [TAG_A, TAG_A] }, "Hay etiquetas repetidas"],
  ])("rechaza %s", (_name, overrides, message) => {
    const result = bookUploadMetaSchema.safeParse({ ...validMeta, ...overrides });
    expect(result.success).toBe(false);
    expect(messages(result).join(" | ")).toContain(message);
  });
});

describe("bookUpdateSchema", () => {
  it("acepta un solo campo", () => {
    expect(bookUpdateSchema.parse({ title: " Nuevo " })).toEqual({ title: "Nuevo" });
    expect(bookUpdateSchema.parse({ author: null })).toEqual({ author: null });
    expect(bookUpdateSchema.parse({ tagIds: [] })).toEqual({ tagIds: [] });
  });

  it("rechaza un objeto vacío", () => {
    const result = bookUpdateSchema.safeParse({});
    expect(messages(result)).toEqual(["No hay nada para actualizar"]);
  });

  it("rechaza un título vacío", () => {
    expect(bookUpdateSchema.safeParse({ title: "" }).success).toBe(false);
  });
});

describe("createTagSchema", () => {
  it("recorta el nombre", () => {
    expect(createTagSchema.parse({ name: "  Física " })).toEqual({ name: "Física" });
  });

  it.each([
    ["vacío", "  ", "es obligatorio"],
    ["largo", "x".repeat(TAG_NAME_MAX + 1), `hasta ${TAG_NAME_MAX}`],
  ])("rechaza un nombre %s", (_name, name, message) => {
    expect(messages(createTagSchema.safeParse({ name })).join(" | ")).toContain(message);
  });
});
