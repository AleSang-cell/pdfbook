import { bookDetailsSchema, validate, type Book, type BookDetails } from '@pdfbook/shared';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { uploadBook } from '../api/books';
import { ApiRequestError, getErrorMessage } from '../api/client';
import { saveTags } from '../api/tags';
import { Dialog } from '../components/Dialog';
import { Form } from '../components/Form';
import type { PdfAnalysis } from '../pdf/analyze-pdf';
import { RejectedFileError } from '../pdf/rejected-file-error';
import { CoverPreview } from './CoverPreview';
import { prepareUpload } from './prepare-upload';
import { getTagNames, toTagDraft } from './tag-draft';
import { TagField } from './TagField';

interface UploadDialogProps {
  file: File;
  /** Vuelve a pedir la biblioteca al servidor. */
  refreshBooks: () => Promise<Book[]>;
  onUploaded: (book: Book) => void;
  onClose: () => void;
}

type Preparation =
  | { status: 'analyzing' }
  | { status: 'rejected'; message: string }
  | { status: 'ready'; analysis: PdfAnalysis };

export function UploadDialog({ file, refreshBooks, onUploaded, onClose }: UploadDialogProps) {
  const [preparation, setPreparation] = useState<Preparation>({ status: 'analyzing' });
  /** De 0 a 1, o `null` si no se está subiendo. */
  const [progress, setProgress] = useState<number | null>(null);
  const [tagDraft, setTagDraft] = useState(() => toTagDraft([]));
  const uploadController = useRef<AbortController>(null);

  const prepare = useEffectEvent((signal: AbortSignal) =>
    prepareUpload(file, { fetchBooks: refreshBooks, signal }),
  );

  useEffect(() => {
    const controller = new AbortController();
    prepare(controller.signal).then(
      (analysis) => {
        if (!controller.signal.aborted) setPreparation({ status: 'ready', analysis });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof RejectedFileError ? error.message : getErrorMessage(error);
        setPreparation({ status: 'rejected', message });
      },
    );
    return () => controller.abort();
  }, [file]);

  // Cerrar el diálogo, de cualquier forma, cancela la subida.
  useEffect(() => () => uploadController.current?.abort(), []);

  async function handleSubmit(details: BookDetails, { cover, pageCount, hasText }: PdfAnalysis) {
    const controller = new AbortController();
    uploadController.current = controller;
    setProgress(0);
    try {
      const tagIds = await saveTags(getTagNames(tagDraft));
      const book = await uploadBook(
        { ...details, pdf: file, cover, pageCount, hasText, tagIds },
        { signal: controller.signal, onProgress: setProgress },
      );
      onUploaded(book);
      onClose();
    } catch (error) {
      if (controller.signal.aborted) return;
      // Está en el servidor pero no en pantalla: por ejemplo, se subió desde otra pestaña.
      if (error instanceof ApiRequestError && error.status === 409) {
        refreshBooks().catch(() => {});
      }
      throw error;
    } finally {
      setProgress(null);
    }
  }

  const isUploading = progress !== null;
  // Con todo enviado, el servidor ya está guardando el libro: cancelar no lo evitaría.
  const isSaving = progress === 1;

  return (
    <Dialog title="Subir libro" isBusy={isUploading} isWide onClose={onClose}>
      <p className="file-name muted">{file.name}</p>
      {preparation.status === 'analyzing' && (
        <>
          <div role="status">
            <label className="progress">
              Analizando el PDF…
              <progress />
            </label>
          </div>
          <div className="form-actions">
            <button className="button" type="button" onClick={onClose}>
              Cancelar
            </button>
          </div>
        </>
      )}

      {preparation.status === 'rejected' && (
        <>
          <p role="alert">{preparation.message}</p>
          <div className="form-actions">
            <button className="button" type="button" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </>
      )}

      {preparation.status === 'ready' && (
        <div className="upload-details">
          <CoverPreview cover={preparation.analysis.cover} />
          <Form
            submitLabel="Subir"
            fields={[
              {
                name: 'title',
                label: 'Título',
                type: 'text',
                autoComplete: 'off',
                defaultValue: preparation.analysis.title,
              },
              {
                name: 'author',
                label: 'Autor (opcional)',
                type: 'text',
                autoComplete: 'off',
                defaultValue: preparation.analysis.author,
              },
            ]}
            validate={(input) => validate(bookDetailsSchema, input)}
            onSubmit={(details) => handleSubmit(details, preparation.analysis)}
            actions={
              <button className="button" type="button" disabled={isSaving} onClick={onClose}>
                Cancelar
              </button>
            }
          >
            <TagField draft={tagDraft} isDisabled={isUploading} onChange={setTagDraft} />
            {!preparation.analysis.hasText && (
              <p className="notice">
                Este PDF no tiene texto, probablemente porque es un escaneo. Lo podés subir igual,
                pero no vas a poder subrayarlo.
              </p>
            )}
            {isUploading && (
              <label className="progress">
                {isSaving ? 'Guardando…' : `Subiendo… ${Math.floor(progress * 100)} %`}
                <progress value={progress} max={1} />
              </label>
            )}
          </Form>
        </div>
      )}
    </Dialog>
  );
}
