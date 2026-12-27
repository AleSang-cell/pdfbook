import type { Annotation } from '@pdfbook/shared';
import { useMemo } from 'react';
import {
  getAnnotationLabel,
  getEmptyMessage,
  listAnnotations,
  type AnnotationFilter,
} from './annotation-list';
import { AnnotationFilters } from './AnnotationFilters';
import { AnnotationText } from './AnnotationText';

interface AnnotationsPanelProps {
  annotations: readonly Annotation[];
  isLoaded: boolean;
  filter: AnnotationFilter;
  onFilter: (filter: AnnotationFilter) => void;
  onSelect: (annotation: Annotation) => void;
  onAddNote: () => void;
  /** Recibe las que se ven con el filtro, en el orden del libro. */
  onExport: (annotations: readonly Annotation[]) => void;
}

/** Todas las anotaciones del libro. */
export function AnnotationsPanel({
  annotations,
  isLoaded,
  filter,
  onFilter,
  onSelect,
  onAddNote,
  onExport,
}: AnnotationsPanelProps) {
  const list = useMemo(() => listAnnotations(annotations, filter), [annotations, filter]);

  return (
    <aside className="annotations-panel" aria-label="Anotaciones">
      <h2>Anotaciones</h2>
      <AnnotationFilters filter={filter} onFilter={onFilter} />
      {list.length === 0 ? (
        <p className="muted">{isLoaded ? getEmptyMessage(annotations) : 'Cargando…'}</p>
      ) : (
        <ul className="annotation-list">
          {list.map((annotation) => (
            <li key={annotation.id}>
              <button
                className="annotation-entry"
                type="button"
                onClick={() => onSelect(annotation)}
              >
                <span className="annotation-heading">
                  <span>{getAnnotationLabel(annotation)}</span>
                  <span>Página {annotation.page}</span>
                </span>
                <AnnotationText annotation={annotation} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="button" type="button" onClick={onAddNote}>
        Agregar nota a esta página
      </button>
      <button
        className="button"
        type="button"
        disabled={!isLoaded || list.length === 0}
        onClick={() => onExport(list)}
      >
        Exportar a Markdown
      </button>
    </aside>
  );
}
