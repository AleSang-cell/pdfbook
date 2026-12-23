import type { Settings, Theme } from '@pdfbook/shared';
import type { ReactNode, Ref } from 'react';
import { Link } from 'react-router';
import { BAR_HEIGHT } from './page-layout';

const THEME_LABELS: [Theme, string][] = [
  ['light', 'Claro'],
  ['sepia', 'Sepia'],
  ['dark', 'Oscuro'],
];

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
  settings: Settings;
  isVisible: boolean;
  isOutlineOpen: boolean;
  /** El libro todavía se está abriendo. */
  isLoading: boolean;
  onChangeSettings: (change: Partial<Settings>) => void;
  onToggleOutline: () => void;
  /** Se usó un botón con el mouse: el foco puede volver a la lectura. */
  onMouseUse: () => void;
  /** Con el teclado se puede llegar a la barra aunque esté oculta. */
  onFocus: () => void;
  /** El número de página. */
  children: ReactNode;
}

export function ReaderBar({
  ref,
  title,
  settings,
  isVisible,
  isOutlineOpen,
  isLoading,
  onChangeSettings,
  onToggleOutline,
  onMouseUse,
  onFocus,
  children,
}: ReaderBarProps) {
  const isFitToWidth = settings.zoom === 'width';
  const zoomAction = isFitToWidth ? 'Ajustar a la página' : 'Ajustar al ancho';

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
      <div
        className="reader-tools"
        onClick={({ detail }) => {
          // Con el teclado, `detail` es 0.
          if (detail > 0) onMouseUse();
        }}
      >
        <div className="theme-options" role="group" aria-label="Tema">
          {THEME_LABELS.map(([theme, label]) => (
            <button
              key={theme}
              className="theme-option"
              type="button"
              aria-pressed={settings.theme === theme}
              onClick={() => onChangeSettings({ theme })}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          className="icon-button"
          type="button"
          title={zoomAction}
          aria-label={zoomAction}
          onClick={() => onChangeSettings({ zoom: isFitToWidth ? 'page' : 'width' })}
        >
          <Icon>
            {isFitToWidth ? (
              <path d="M3 3h14M3 17h14M10 5.5v9M7.5 8 10 5.5 12.5 8M7.5 12l2.5 2.5 2.5-2.5" />
            ) : (
              <path d="M3 3v14M17 3v14M5.5 10h9M8 7.5 5.5 10 8 12.5M12 7.5l2.5 2.5-2.5 2.5" />
            )}
          </Icon>
        </button>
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
