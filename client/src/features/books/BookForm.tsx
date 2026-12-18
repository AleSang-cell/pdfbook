import { AUTHOR_MAX, TITLE_MAX } from "@pdfbook/shared";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { TextField } from "../../components/TextField";
import button from "../../styles/button.module.css";
import dialog from "../../styles/dialog.module.css";
import { TagPicker } from "../tags/TagPicker";
import type { TagsState } from "../tags/use-tags";
import {
  validateBookForm,
  type BookFormData,
  type BookFormErrors,
  type BookFormField,
  type BookFormValues,
} from "./book-form";
import styles from "./book-form.module.css";

type BookFormProps = {
  heading: string;
  headingId: string;
  values: BookFormValues;
  onChange: (values: Partial<BookFormValues>) => void;
  tags: TagsState;
  submitLabel: string;
  /**
   * Mientras se guarda no se puede editar ni volver a enviar. Se usa readOnly y aria-disabled
   * en lugar de disabled: un control deshabilitado pierde el foco y el diálogo se queda sin él.
   */
  submitting?: boolean;
  submittingLabel?: string;
  /** Error al guardar, debajo de los campos */
  error?: string | null;
  /** Avisos arriba de los campos */
  notices?: ReactNode;
  /** Columna de la izquierda (la portada) */
  aside?: ReactNode;
  onSubmit: (data: BookFormData) => void;
  onCancel: () => void;
};

/**
 * Título, autor y etiquetas de un libro, con validación. Lo usan el diálogo de subida y el
 * de edición; las etiquetas nuevas las crea quien recibe onSubmit, al confirmar.
 */
export function BookForm({
  heading,
  headingId,
  values,
  onChange,
  tags,
  submitLabel,
  submitting = false,
  submittingLabel,
  error,
  notices,
  aside,
  onSubmit,
  onCancel,
}: BookFormProps) {
  const [errors, setErrors] = useState<BookFormErrors>({});
  const inputs = useRef<Partial<Record<BookFormField, HTMLInputElement | null>>>({});

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const result = validateBookForm(values);
    if (!result.ok) {
      setErrors(result.errors);
      const first = (["title", "author"] as const).find((field) => result.errors[field]);
      if (first) inputs.current[first]?.focus();
      return;
    }
    onSubmit(result.data);
  }

  const change = (field: BookFormField) => (value: string) => {
    onChange({ [field]: value });
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  };

  return (
    <form className={dialog.panel} onSubmit={handleSubmit} noValidate aria-labelledby={headingId}>
      <h2 id={headingId} className={dialog.heading}>
        {heading}
      </h2>
      {notices}
      <div className={aside ? styles.layout : undefined}>
        {aside && <div className={styles.aside}>{aside}</div>}
        <div className={styles.fields}>
          <TextField
            label="Título"
            value={values.title}
            maxLength={TITLE_MAX}
            required
            readOnly={submitting}
            // autoFocus sirve si el diálogo ya estaba abierto; data-autofocus lo usa <Modal>
            autoFocus
            data-autofocus=""
            error={errors.title}
            ref={(el) => {
              inputs.current.title = el;
            }}
            onChange={(event) => change("title")(event.target.value)}
          />
          <TextField
            label="Autor"
            hint="Opcional"
            value={values.author}
            maxLength={AUTHOR_MAX}
            readOnly={submitting}
            error={errors.author}
            ref={(el) => {
              inputs.current.author = el;
            }}
            onChange={(event) => change("author")(event.target.value)}
          />
          <TagPicker
            tags={tags}
            selection={values.tags}
            disabled={submitting}
            onChange={(selection) => onChange({ tags: selection })}
          />
        </div>
      </div>
      {error && (
        <p className={dialog.errorMessage} role="alert">
          {error}
        </p>
      )}
      <div className={dialog.actions}>
        <button
          type="button"
          className={`${button.button} ${button.secondary}`}
          onClick={() => {
            if (!submitting) onCancel();
          }}
          aria-disabled={submitting || undefined}
        >
          Cancelar
        </button>
        <button
          type="submit"
          className={`${button.button} ${button.primary}`}
          aria-disabled={submitting || undefined}
        >
          {submitting ? (submittingLabel ?? submitLabel) : submitLabel}
        </button>
      </div>
    </form>
  );
}
