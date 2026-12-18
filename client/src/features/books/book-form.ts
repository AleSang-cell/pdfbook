import { bookUpdateSchema } from "@pdfbook/shared";
import type { TagSelection } from "../tags/tag-selection";

/** Lo que se edita en el formulario de un libro (al subirlo o al editarlo) */
export type BookFormValues = {
  title: string;
  author: string;
  tags: TagSelection;
};

/** Título y autor ya validados (autor vacío → null). Las etiquetas se resuelven aparte */
export type BookFormData = { title: string; author: string | null };

export type BookFormField = "title" | "author";
export type BookFormErrors = Partial<Record<BookFormField, string>>;

export type BookFormValidation =
  { ok: true; data: BookFormData } | { ok: false; errors: BookFormErrors };

/** Valida título y autor con las mismas reglas que el server (schemas de @pdfbook/shared) */
export function validateBookForm(
  values: Pick<BookFormValues, "title" | "author">,
): BookFormValidation {
  const result = bookUpdateSchema.safeParse({ title: values.title, author: values.author });
  if (result.success) {
    return {
      ok: true,
      data: { title: result.data.title ?? "", author: result.data.author ?? null },
    };
  }
  const errors: BookFormErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (field === "title" || field === "author") errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}
