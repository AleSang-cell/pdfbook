import type { ReactNode, Ref } from 'react';
import { Link } from 'react-router';
import { BAR_HEIGHT } from './page-layout';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

interface ReaderBarProps {
  ref: Ref<HTMLElement>;
  title: string;
  isVisible: boolean;
  isOutlineOpen: boolean;
  /** El libro todavía se está abriendo. */
  isLoading: boolean;
  onToggleOutline: () => void;
  /** Con el teclado se puede llegar a la barra aunque esté oculta. */
  onFocus: () => void;
  /** El número de página. */
  children: ReactNode;
}

export function ReaderBar({
  ref,
  title,
  isVisible,
  isOutlineOpen,
  isLoading,
  onToggleOutline,
  onFocus,
  children,
}: ReaderBarProps) {
  return (
    <header
      ref={ref}
      className={isVisible ? 'reader-bar' : 'reader-bar hidden'}
      style={{ height: BAR_HEIGHT }}
      onFocus={onFocus}
    >
      <div className="reader-heading">
        <Link className="icon-button" to="/library" aria-label="Volver a la biblioteca">
          <Icon>
            <path d="m12.5 4-6 6 6 6" />
          </Icon>
        </Link>
        <h1 title={title}>{title}</h1>
      </div>
      {children}
      <div className="reader-tools">
        <button
          className="icon-button"
          type="button"
          title="Índice"
          aria-label="Índice"
          aria-expanded={isOutlineOpen}
          disabled={isLoading}
          onClick={onToggleOutline}
        >
          <Icon>
            <path d="M3 5h1.5M3 10h1.5M3 15h1.5M7.5 5H17M7.5 10H17M7.5 15H17" />
          </Icon>
        </button>
      </div>
    </header>
  );
}
