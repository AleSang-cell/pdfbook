import type { Settings, Theme } from '@pdfbook/shared';
import type { ReactNode, Ref } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { BAR_HEIGHT } from './page-layout';

const THEME_LABELS: [Theme, string][] = [
  ['light', 'Claro'],
  ['sepia', 'Sepia'],
  ['dark', 'Oscuro'],
];

interface ReaderBarProps {
  ref: Ref<HTMLElement>;
  title: string;
  settings: Settings;
  isVisible: boolean;
  isOutlineOpen: boolean;
  isSearchOpen: boolean;
  isAnnotationsOpen: boolean;
  isShortcutsOpen: boolean;
  /** La página actual tiene un marcador. */
  isBookmarked: boolean;
  canBookmark: boolean;
  /** El libro todavía se está abriendo. */
  isLoading: boolean;
  onChangeSettings: (change: Partial<Settings>) => void;
  onToggleOutline: () => void;
  onToggleSearch: () => void;
  onToggleBookmark: () => void;
  onToggleAnnotations: () => void;
  onToggleShortcuts: () => void;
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
  isSearchOpen,
  isAnnotationsOpen,
  isShortcutsOpen,
  isBookmarked,
  canBookmark,
  isLoading,
  onChangeSettings,
  onToggleOutline,
  onToggleSearch,
  onToggleBookmark,
  onToggleAnnotations,
  onToggleShortcuts,
  onMouseUse,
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
        <button
          className="icon-button"
          type="button"
          title="Buscar (Ctrl + F)"
          aria-label="Buscar"
          aria-expanded={isSearchOpen}
          disabled={isLoading}
          onClick={onToggleSearch}
        >
          <Icon>
            <circle cx="8.8" cy="8.8" r="5.3" />
            <path d="m12.8 12.8 4.4 4.4" />
          </Icon>
        </button>
        <button
          className="icon-button"
          type="button"
          title={isBookmarked ? 'Quitar el marcador (B)' : 'Marcar la página (B)'}
          aria-label="Marcador en esta página"
          aria-pressed={isBookmarked}
          disabled={isLoading || !canBookmark}
          onClick={onToggleBookmark}
        >
          <Icon>
            <path d="M6 3.5h8v13l-4-3.3-4 3.3z" />
          </Icon>
        </button>
        <button
          className="icon-button with-label"
          type="button"
          title="Anotaciones (A)"
          aria-label="Anotaciones"
          aria-expanded={isAnnotationsOpen}
          disabled={isLoading}
          onClick={onToggleAnnotations}
        >
          <Icon>
            <path d="M3 4h14v12H3zM12 4v12" />
          </Icon>
          <span>Anotaciones</span>
        </button>
        <button
          className="icon-button"
          type="button"
          title="Atajos de teclado (?)"
          aria-label="Atajos de teclado"
          aria-expanded={isShortcutsOpen}
          disabled={isLoading}
          onClick={onToggleShortcuts}
        >
          <Icon>
            <rect x="2.8" y="2.8" width="14.4" height="14.4" rx="2.5" />
            <path d="M7.8 8.1a2.2 2.2 0 1 1 3.4 1.8c-.8.5-1.2.9-1.2 1.7M10 13.2v1.5" />
          </Icon>
        </button>
      </div>
    </header>
  );
}
