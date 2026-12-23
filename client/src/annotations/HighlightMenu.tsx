import type { HighlightColor } from '@pdfbook/shared';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import type { Box } from '../pdf/selected-text';
import { COLOR_LABELS } from './highlights';
import { getMenuPosition } from './menu-position';

interface HighlightMenuProps {
  first: Box;
  last: Box;
  view: Box;
  /** El que usa el atajo. */
  lastColor: HighlightColor;
  /** Solo para texto recién seleccionado. */
  onHighlight?: (color: HighlightColor) => void;
  /** Falla si el navegador no deja copiar. */
  onCopy: () => Promise<void>;
  /** Solo para un subrayado que ya existe. */
  onDelete?: () => void;
}

export function HighlightMenu({
  first,
  last,
  view,
  lastColor,
  onHighlight,
  onCopy,
  onDelete,
}: HighlightMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  /** `null` hasta medirlo. */
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: element.offsetWidth, height: element.offsetHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const position = size && getMenuPosition({ first, last, view, ...size });

  return (
    <div
      ref={ref}
      className="highlight-menu"
      role="group"
      aria-label={onHighlight ? 'Texto seleccionado' : 'Subrayado'}
      style={position ?? { visibility: 'hidden' }}
      // Un clic en el menú no tiene que perder la selección ni el foco de la lectura.
      onMouseDown={(event) => event.preventDefault()}
    >
      {onHighlight && (
        <>
          {COLOR_LABELS.map(([color, label]) => (
            <button
              key={color}
              className={color === lastColor ? 'color-option current' : 'color-option'}
              type="button"
              title={color === lastColor ? `${label} (H)` : undefined}
              onClick={() => onHighlight(color)}
            >
              <span className="swatch" data-color={color} />
              {label}
            </button>
          ))}
          <span className="menu-divider" />
        </>
      )}
      <button
        className="menu-action"
        type="button"
        onClick={() => {
          onCopy().then(
            () => setIsCopied(true),
            () => setIsCopied(false),
          );
        }}
      >
        <Icon>
          <path d="M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7" />
        </Icon>
        <span role="status">{isCopied ? 'Copiado' : 'Copiar'}</span>
      </button>
      {onDelete && (
        <button className="menu-action" type="button" onClick={onDelete}>
          <Icon>
            <path d="M3.5 5.5h13M8 5.5v-2h4v2M5.5 5.5l.7 11h7.6l.7-11" />
          </Icon>
          Borrar
        </button>
      )}
    </div>
  );
}
