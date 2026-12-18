import type { Book } from "@pdfbook/shared";
import { useId, useState } from "react";
import { Modal } from "../../components/Modal";
import { ApiRequestError } from "../../lib/api";
import { updateBook } from "../../lib/books-api";
import { createTag, listTags } from "../../lib/tags-api";
import type { BookFormData, BookFormValues } from "../books/book-form";
import { BookForm } from "../books/BookForm";
import { resolveTagIds, tagSelectionFromTags } from "../tags/tag-selection";
import { loadedTags, type TagsStore } from "../tags/use-tags";
import { BookCover } from "./BookCover";

type EditBookDialogProps = {
  book: Book;
  tags: TagsStore;
  onSaved: (book: Book) => void;
  /** El libro ya no existe (se borró desde otra pestaña) */
  onGone: (book: Book) => void;
  onClose: () => void;
};

const isNotFound = (error: unknown) =>
  error instanceof ApiRequestError && error.error.code === "NOT_FOUND";

/** Editar título, autor y etiquetas: PATCH /books/:id */
export function EditBookDialog({ book, tags, onSaved, onGone, onClose }: EditBookDialogProps) {
  const headingId = useId();
  const [values, setValues] = useState<BookFormValues>(() => ({
    title: book.title,
    author: book.author ?? "",
    tags: tagSelectionFromTags(book.tags),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(data: BookFormData) {
    setSaving(true);
    setError(null);
    try {
      // Las etiquetas nuevas se crean recién ahora, al confirmar
      const resolved = await resolveTagIds(values.tags, loadedTags(tags.state), {
        createTag,
        listTags: () => listTags(),
      });
      tags.replace(resolved.tags);
      // Si después falla el PATCH, al reintentar no se vuelven a crear
      setValues((current) => ({
        ...current,
        tags: { selectedIds: resolved.tagIds, newNames: [] },
      }));
      const updated = await updateBook(book.id, { ...data, tagIds: resolved.tagIds });
      onSaved(updated);
    } catch (caught) {
      if (isNotFound(caught)) {
        onGone(book);
        return;
      }
      setError(
        caught instanceof ApiRequestError
          ? caught.message
          : "No se pudieron guardar los cambios. Probá de nuevo",
      );
      setSaving(false);
    }
  }

  return (
    <Modal
      labelledBy={headingId}
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <BookForm
        heading="Editar libro"
        headingId={headingId}
        values={values}
        onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
        tags={tags.state}
        submitLabel="Guardar cambios"
        submittingLabel="Guardando…"
        submitting={saving}
        error={error}
        aside={<BookCover bookId={book.id} title={book.title} eager />}
        onSubmit={(data) => void save(data)}
        onCancel={onClose}
      />
    </Modal>
  );
}
