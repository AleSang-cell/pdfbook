import { PDF_MIME_TYPE } from "@pdfbook/shared";
import {
  useEffect,
  useId,
  useRef,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import button from "../../styles/button.module.css";
import dialog from "../../styles/dialog.module.css";
import { UploadForm } from "./UploadForm";
import { isDialogOpen, type UploadState } from "./upload-flow";
import type { UploadFlow } from "./use-upload-flow";
import styles from "./upload.module.css";

type UploadDialogProps = {
  flow: UploadFlow;
  /** El <input type="file"> oculto: los botones "Subir" de la página lo abren con click() */
  inputRef: RefObject<HTMLInputElement | null>;
  /** Recibe el foco al cerrar el diálogo (el botón que lo abrió) */
  returnFocusRef: RefObject<HTMLElement | null>;
  /** "Ver en la biblioteca" cuando el libro ya estaba subido */
  onShowDuplicate: (bookId: string) => void;
};

/** Texto para la región aria-live del diálogo */
function announcement(state: UploadState): string {
  switch (state.status) {
    case "analyzing":
      return "Leyendo el PDF…";
    case "form":
      return "Listo. Revisá los datos del libro antes de subirlo.";
    case "uploading":
      return state.progress >= 1
        ? "Terminando de guardar el libro…"
        : `Subiendo «${state.meta.title}»…`;
    case "error":
      return state.error.message;
    default:
      return "";
  }
}

export function UploadDialog({
  flow,
  inputRef,
  returnFocusRef,
  onShowDuplicate,
}: UploadDialogProps) {
  const { state } = flow;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const duplicateBookId = state.status === "error" ? state.error.duplicateBookId : undefined;
  const headingId = useId();
  const open = isDialogOpen(state);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      // showModal atrapa el foco y deja inerte el resto de la página
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      const target = returnFocusRef.current;
      if (target?.isConnected) target.focus();
    }
  }, [open, returnFocusRef]);

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Escape") return;
    // Evita el cierre nativo: el estado decide (si está subiendo, Esc cancela solo la subida)
    event.preventDefault();
    flow.cancel();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Así elegir el mismo archivo otra vez vuelve a disparar change
    event.target.value = "";
    if (file) flow.start(file);
  }

  const chooseAnother = () => inputRef.current?.click();

  return (
    <dialog
      ref={dialogRef}
      className={dialog.dialog}
      aria-labelledby={headingId}
      onKeyDown={handleKeyDown}
      onCancel={(event) => event.preventDefault()}
    >
      {/*
        El input vive dentro del diálogo: cuando el diálogo está abierto el resto de la página
        queda inerte, y "Elegir otro archivo" tiene que poder abrirlo igual.
      */}
      <input
        ref={inputRef}
        type="file"
        accept={PDF_MIME_TYPE}
        hidden
        tabIndex={-1}
        onChange={handleFileChange}
      />
      <p className="visually-hidden" role="status">
        {announcement(state)}
      </p>

      {state.status === "analyzing" && (
        <div className={dialog.panel}>
          <h2 id={headingId} className={dialog.heading}>
            Leyendo el PDF…
          </h2>
          <p className={dialog.fileName}>{state.file.name}</p>
          <div className={styles.spinner} aria-hidden="true" />
          {flow.notice && <p className={dialog.notice}>{flow.notice}</p>}
          <div className={dialog.actions}>
            <button
              type="button"
              className={`${button.button} ${button.secondary}`}
              onClick={flow.cancel}
              autoFocus
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {state.status === "form" && (
        <UploadForm
          upload={state}
          tags={flow.tags}
          notice={flow.notice}
          headingId={headingId}
          onEdit={flow.edit}
          onSubmit={flow.submit}
          onCancel={flow.cancel}
        />
      )}

      {state.status === "uploading" && (
        <div className={dialog.panel}>
          <h2 id={headingId} className={dialog.heading}>
            Subiendo libro
          </h2>
          <p className={dialog.fileName}>«{state.meta.title}»</p>
          <progress
            className={styles.progress}
            value={state.progress}
            max={1}
            aria-labelledby={headingId}
          />
          <p className={dialog.muted}>
            {state.progress >= 1
              ? "Terminando de guardar…"
              : `${Math.round(state.progress * 100)} %`}
          </p>
          <div className={dialog.actions}>
            <button
              type="button"
              className={`${button.button} ${button.secondary}`}
              onClick={flow.cancel}
              autoFocus
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {state.status === "error" && (
        <div className={dialog.panel}>
          <h2 id={headingId} className={dialog.heading}>
            {state.upload ? "No se pudo subir el libro" : "No se pudo leer el PDF"}
          </h2>
          <p className={dialog.errorMessage}>{state.error.message}</p>
          <p className={dialog.fileName}>{state.file.name}</p>
          <div className={dialog.actions}>
            <button
              type="button"
              className={`${button.button} ${button.secondary}`}
              onClick={flow.cancel}
            >
              Cerrar
            </button>
            {state.upload && !state.error.duplicateBookId && (
              <button
                type="button"
                className={`${button.button} ${button.secondary}`}
                onClick={flow.backToForm}
              >
                Volver al formulario
              </button>
            )}
            <button
              type="button"
              className={`${button.button} ${
                state.error.retryable || duplicateBookId ? button.secondary : button.primary
              }`}
              onClick={chooseAnother}
              autoFocus={!state.error.retryable && !duplicateBookId}
            >
              Elegir otro archivo
            </button>
            {duplicateBookId && (
              <button
                type="button"
                className={`${button.button} ${button.primary}`}
                onClick={() => onShowDuplicate(duplicateBookId)}
                autoFocus
              >
                Ver en la biblioteca
              </button>
            )}
            {state.error.retryable && (
              <button
                type="button"
                className={`${button.button} ${button.primary}`}
                onClick={flow.retry}
                autoFocus
              >
                Reintentar
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
