import { TITLE_MAX } from "@pdfbook/shared";
import { describe, expect, it } from "vitest";
import { validateBookForm } from "./book-form";

describe("validateBookForm", () => {
  it("recorta los espacios y deja el autor vacío como null", () => {
    expect(validateBookForm({ title: "  El Aleph ", author: "   " })).toEqual({
      ok: true,
      data: { title: "El Aleph", author: null },
    });
    expect(validateBookForm({ title: "El Aleph", author: " Borges " })).toEqual({
      ok: true,
      data: { title: "El Aleph", author: "Borges" },
    });
  });

  it("el título es obligatorio", () => {
    expect(validateBookForm({ title: "  ", author: "" })).toEqual({
      ok: false,
      errors: { title: "El título es obligatorio" },
    });
  });

  it("respeta el largo máximo del server", () => {
    const result = validateBookForm({ title: "x".repeat(TITLE_MAX + 1), author: "" });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors.title).toMatch(/hasta/);
  });
});
