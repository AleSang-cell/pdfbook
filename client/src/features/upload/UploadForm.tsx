import type { BookUploadMeta } from "@pdfbook/shared";
import { useCallback } from "react";
import dialog from "../../styles/dialog.module.css";
import { BookForm } from "../books/BookForm";
import type { TagsState } from "../tags/use-tags";
import type { PreparedUpload, UploadDraft } from "./upload-flow";
import styles from "./upload.module.css";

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

  return (
    <BookForm
      heading="Subir libro"
      headingId={headingId}
      values={draft}
      onChange={onEdit}
      tags={tags}
      submitLabel="Subir libro"
      notices={
        <>
          {notice && <p className={dialog.notice}>{notice}</p>}
          {!analysis.meta.hasText && (
            <p className={dialog.warning}>
              Este PDF no tiene texto (parece escaneado). Vas a poder leerlo, pero no subrayar.
            </p>
          )}
        </>
      }
      aside={
        <figure className={styles.coverFigure}>
          <img ref={coverRef} className={styles.cover} alt="Portada del libro (página 1)" />
          <figcaption className={dialog.muted}>
            {analysis.meta.pageCount} {analysis.meta.pageCount === 1 ? "página" : "páginas"} ·{" "}
            {formatSize(file.size)}
          </figcaption>
        </figure>
      }
      onSubmit={(data) =>
        onSubmit({
          ...data,
          pageCount: analysis.meta.pageCount,
          hasText: analysis.meta.hasText,
        })
      }
      onCancel={onCancel}
    />
  );
}
