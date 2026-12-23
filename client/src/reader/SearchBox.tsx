import { useEffect, useRef } from 'react';
import { Icon } from '../components/Icon';

interface SearchBoxProps {
  text: string;
  /** Cambia cada vez que se pide buscar: vuelve a tomar el foco. */
  focusRequest: number;
  /** Cuántos resultados hay, o por qué no hay. */
  status: string;
  hasResults: boolean;
  onChange: (text: string) => void;
  onStep: (direction: 1 | -1) => void;
  onClose: () => void;
}

export function SearchBox({
  text,
  focusRequest,
  status,
  hasResults,
  onChange,
  onStep,
  onClose,
}: SearchBoxProps) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, [focusRequest]);

  return (
    <div className="search-box" role="search">
      <input
        ref={ref}
        type="text"
        autoComplete="off"
        spellCheck={false}
        placeholder="Buscar en el libro"
        aria-label="Buscar en el libro"
        value={text}
        onChange={({ currentTarget }) => onChange(currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          onStep(event.shiftKey ? -1 : 1);
        }}
      />
      <span className="search-status muted" role="status">
        {status}
      </span>
      <button
        className="icon-button"
        type="button"
        title="Anterior (Mayús + Enter)"
        aria-label="Resultado anterior"
        disabled={!hasResults}
        onClick={() => onStep(-1)}
      >
        <Icon>
          <path d="m4.5 12.5 5.5-6 5.5 6" />
        </Icon>
      </button>
      <button
        className="icon-button"
        type="button"
        title="Siguiente (Enter)"
        aria-label="Resultado siguiente"
        disabled={!hasResults}
        onClick={() => onStep(1)}
      >
        <Icon>
          <path d="m4.5 7.5 5.5 6 5.5-6" />
        </Icon>
      </button>
      <button
        className="icon-button"
        type="button"
        title="Cerrar (Esc)"
        aria-label="Cerrar la búsqueda"
        onClick={onClose}
      >
        <Icon>
          <path d="m5 5 10 10M15 5 5 15" />
        </Icon>
      </button>
    </div>
  );
}
