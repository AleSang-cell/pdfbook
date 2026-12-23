import { useId, useState } from 'react';
import { parsePageNumber } from './page-number';

interface PageInputProps {
  currentPage: number;
  pageCount: number;
  isDisabled: boolean;
  onGoToPage: (page: number) => void;
  /** Se descartó lo escrito con Esc. */
  onCancel: () => void;
}

/** Muestra la página actual y permite escribir otra para ir. */
export function PageInput({
  currentPage,
  pageCount,
  isDisabled,
  onGoToPage,
  onCancel,
}: PageInputProps) {
  const id = useId();
  /** Lo que se está escribiendo, o `null` si no se está editando. */
  const [draft, setDraft] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);

  function stopEditing() {
    setDraft(null);
    setHasError(false);
  }

  return (
    <form
      className="page-input muted"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const page = draft === null ? currentPage : parsePageNumber(draft, pageCount);
        if (page === null) {
          setHasError(true);
          return;
        }
        stopEditing();
        onGoToPage(page);
      }}
    >
      <label htmlFor={id}>Página</label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={isDisabled}
        value={draft ?? currentPage}
        style={{ width: `${Math.max(3, String(pageCount).length) + 2}ch` }}
        aria-invalid={hasError || undefined}
        aria-describedby={hasError ? `${id}-error` : undefined}
        onFocus={({ currentTarget }) => currentTarget.select()}
        onChange={({ currentTarget }) => {
          setDraft(currentTarget.value);
          setHasError(false);
        }}
        onBlur={stopEditing}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          stopEditing();
          onCancel();
        }}
      />
      <span>de {pageCount}</span>
      {hasError && (
        <p className="page-input-error error" id={`${id}-error`} role="alert">
          Escribí un número del 1 al {pageCount}.
        </p>
      )}
    </form>
  );
}
