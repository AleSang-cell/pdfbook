import { useEffect, useRef, useState } from 'react';
import type { OutlineItem } from '../pdf/destination';

type OutlineState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: OutlineItem[] };

interface OutlinePanelProps {
  loadOutline: () => Promise<OutlineItem[]>;
  onSelect: (item: OutlineItem) => void;
}

/** El índice que trae el PDF. */
export function OutlinePanel({ loadOutline, onSelect }: OutlinePanelProps) {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<OutlineState>({ status: 'loading' });

  useEffect(() => {
    ref.current?.focus();
  }, []);

  useEffect(() => {
    let isActive = true;
    loadOutline().then(
      (items) => {
        if (isActive) setState({ status: 'ready', items });
      },
      (error: unknown) => {
        console.error(error);
        if (isActive) setState({ status: 'error' });
      },
    );
    return () => {
      isActive = false;
    };
  }, [loadOutline]);

  return (
    <nav ref={ref} className="outline-panel" aria-label="Índice" tabIndex={-1}>
      <h2>Índice</h2>
      {state.status === 'loading' && <p className="muted">Cargando…</p>}
      {state.status === 'error' && <p className="muted">No pudimos leer el índice.</p>}
      {state.status === 'ready' &&
        (state.items.length === 0 ? (
          <p className="muted">Este PDF no trae un índice.</p>
        ) : (
          <OutlineList items={state.items} onSelect={onSelect} />
        ))}
    </nav>
  );
}

interface OutlineListProps {
  items: OutlineItem[];
  onSelect: (item: OutlineItem) => void;
}

function OutlineList({ items, onSelect }: OutlineListProps) {
  return (
    <ul className="outline-list">
      {items.map((item, index) => (
        // El índice no cambia, y los títulos se pueden repetir.
        <OutlineEntry key={index} item={item} onSelect={onSelect} />
      ))}
    </ul>
  );
}

function OutlineEntry({
  item,
  onSelect,
}: {
  item: OutlineItem;
  onSelect: (item: OutlineItem) => void;
}) {
  const [isOpen, setIsOpen] = useState(item.isOpen);
  const hasItems = item.items.length > 0;

  return (
    <li>
      <div className="outline-entry">
        {hasItems && (
          <button
            className="outline-toggle"
            type="button"
            aria-expanded={isOpen}
            aria-label={`Contenido de ${item.title}`}
            onClick={() => setIsOpen(!isOpen)}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="m4 2 4 4-4 4" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        )}
        {item.destination ? (
          <button className="outline-title" type="button" onClick={() => onSelect(item)}>
            {item.title}
          </button>
        ) : (
          <span className="outline-title">{item.title}</span>
        )}
      </div>
      {hasItems && isOpen && <OutlineList items={item.items} onSelect={onSelect} />}
    </li>
  );
}
