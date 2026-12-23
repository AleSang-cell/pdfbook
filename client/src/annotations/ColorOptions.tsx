import type { HighlightColor } from '@pdfbook/shared';
import { COLOR_LABELS } from './highlights';

interface ColorOptionsProps {
  currentColor: HighlightColor;
  /** Todavía no hay subrayado: `currentColor` es el que usa el atajo. */
  isNew?: boolean;
  onPick: (color: HighlightColor) => void;
}

export function ColorOptions({ currentColor, isNew = false, onPick }: ColorOptionsProps) {
  return COLOR_LABELS.map(([color, label]) => {
    const isCurrent = color === currentColor;
    return (
      <button
        key={color}
        className={isCurrent ? 'color-option current' : 'color-option'}
        type="button"
        title={isNew && isCurrent ? `${label} (H)` : undefined}
        aria-pressed={isNew ? undefined : isCurrent}
        onClick={() => onPick(color)}
      >
        <span className="swatch" data-color={color} />
        {label}
      </button>
    );
  });
}
