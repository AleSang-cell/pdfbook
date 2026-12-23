import type { Annotation } from '@pdfbook/shared';
import { useMemo } from 'react';
import {
  filterByColor,
  filterByType,
  listAnnotations,
  type AnnotationFilter,
  type TypeFilter,
} from './annotation-list';
import { COLOR_LABELS } from './highlights';

const TYPE_LABELS: [TypeFilter, string][] = [
  ['all', 'Todo'],
  ['highlights', 'Subrayados'],
  ['notes', 'Notas'],
  ['bookmarks', 'Marcadores'],
];

function getLabel(annotation: Annotation) {
  if (annotation.type === 'bookmark') return 'Marcador';
  if (annotation.type === 'page_note') return 'Nota de la página';
  return COLOR_LABELS.find(([color]) => color === annotation.color)![1];
}

interface AnnotationsPanelProps {
  annotations: readonly Annotation[];
  isLoaded: boolean;
  filter: AnnotationFilter;
  onFilter: (filter: AnnotationFilter) => void;
  onSelect: (annotation: Annotation) => void;
  onAddNote: () => void;
}

/** Todas las anotaciones del libro. */
export function AnnotationsPanel({
  annotations,
  isLoaded,
  filter,
  onFilter,
  onSelect,
  onAddNote,
}: AnnotationsPanelProps) {
  const list = useMemo(() => listAnnotations(annotations, filter), [annotations, filter]);

  function getEmptyMessage() {
    if (!isLoaded) return 'Cargando…';
    if (annotations.length === 0) return 'Todavía no hay anotaciones en este libro.';
    return 'No hay anotaciones con ese filtro.';
  }

  return (
    <aside className="annotations-panel" aria-label="Anotaciones">
      <h2>Anotaciones</h2>
      <div className="type-filters" role="group" aria-label="Tipo">
        {TYPE_LABELS.map(([type, label]) => (
          <button
            key={type}
            className="filter-option"
            type="button"
            aria-pressed={filter.type === type}
            onClick={() => onFilter(filterByType(filter, type))}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="color-filters" role="group" aria-label="Color">
        {COLOR_LABELS.map(([color, label]) => (
          <button
            key={color}
            className="filter-option"
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={filter.color === color}
            onClick={() => onFilter(filterByColor(filter, color))}
          >
            <span className="swatch" data-color={color} />
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="muted">{getEmptyMessage()}</p>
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
                  <span>{getLabel(annotation)}</span>
                  <span>Página {annotation.page}</span>
                </span>
                {annotation.type === 'highlight' && (
                  <span className="annotation-text">
                    <mark data-color={annotation.color}>{annotation.text}</mark>
                  </span>
                )}
                {annotation.type !== 'bookmark' && annotation.note && (
                  <span className="annotation-text">{annotation.note}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="button" type="button" onClick={onAddNote}>
        Agregar nota a esta página
      </button>
    </aside>
  );
}
