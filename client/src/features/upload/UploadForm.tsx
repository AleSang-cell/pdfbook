import { AUTHOR_MAX, bookUploadMetaSchema, TITLE_MAX, type BookUploadMeta } from "@pdfbook/shared";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { TextField } from "../../components/TextField";
import button from "../../styles/button.module.css";
import { TagPicker } from "./TagPicker";
import type { PreparedUpload, UploadDraft } from "./upload-flow";
import type { TagsState } from "./use-upload-flow";
import styles from "./upload.module.css";

type Field = "title" | "author";
type FieldErrors = Partial<Record<Field, string>>;

type UploadFormProps = {
  upload: PreparedUpload;
  tags: TagsState;
  notice: string | null;
  headingId: string;
  onEdit: (draft: Partial<UploadDraft>) => void;
  /** meta validado, sin tagIds */
  onSubmit: (meta: BookUploadMeta) => void;
  onCancel: () => void;
};

const sizeFormat = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

function formatSize(bytes: number) {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${sizeFormat.format(mb)} MB` : `${sizeFormat.format(bytes / 1024)} KB`;
}

export function UploadForm({
  upload,
  tags,
  notice,
  headingId,
  onEdit,
  onSubmit,
  onCancel,
}: UploadFormProps) {
  const { file, analysis, draft } = upload;
  const [errors, setErrors] = useState<FieldErrors>({});
  const inputs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});

  // La URL de la portada vive lo mismo que la imagen: se revoca al cerrar el formulario
  const coverRef = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return;
      const url = URL.createObjectURL(analysis.cover);
      img.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [analysis.cover],
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = bookUploadMetaSchema.safeParse({
      title: draft.title,
      author: draft.author,
      pageCount: analysis.meta.pageCount,
      hasText: analysis.meta.hasText,
    });
    if (!result.success) {
      const next: FieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (field === "title" || field === "author") next[field] ??= issue.message;
      }
      setErrors(next);
      const first = (["title", "author"] as const).find((field) => next[field]);
      if (first) inputs.current[first]?.focus();
      return;
    }
    onSubmit(result.data);
  }

  const change = (field: Field) => (value: string) => {
    onEdit({ [field]: value });
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        Subir libro
      </h2>
      {notice && <p className={styles.notice}>{notice}</p>}
      {!analysis.meta.hasText && (
        <p className={styles.warning}>
          Este PDF no tiene texto (parece escaneado). Vas a poder leerlo, pero no subrayar.
        </p>
      )}
      <div className={styles.layout}>
        <figure className={styles.coverFigure}>
          <img ref={coverRef} className={styles.cover} alt="Portada del libro (página 1)" />
          <figcaption className={styles.muted}>
            {analysis.meta.pageCount} {analysis.meta.pageCount === 1 ? "página" : "páginas"} ·{" "}
            {formatSize(file.size)}
          </figcaption>
        </figure>
        <div className={styles.fields}>
          <TextField
            label="Título"
            value={draft.title}
            maxLength={TITLE_MAX}
            required
            autoFocus
            error={errors.title}
            ref={(el) => {
              inputs.current.title = el;
            }}
            onChange={(event) => change("title")(event.target.value)}
          />
          <TextField
            label="Autor"
            hint="Opcional"
            value={draft.author}
            maxLength={AUTHOR_MAX}
            error={errors.author}
            ref={(el) => {
              inputs.current.author = el;
            }}
            onChange={(event) => change("author")(event.target.value)}
          />
          <TagPicker
            tags={tags}
            selection={draft.tags}
            onChange={(selection) => onEdit({ tags: selection })}
          />
        </div>
      </div>
      <div className={styles.actions}>
        <button type="button" className={`${button.button} ${button.secondary}`} onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className={`${button.button} ${button.primary}`}>
          Subir libro
        </button>
      </div>
    </form>
  );
}
