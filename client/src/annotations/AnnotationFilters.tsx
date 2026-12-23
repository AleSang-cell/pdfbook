import { filterByColor, filterByType, type AnnotationFilter, type TypeFilter } from './annotation-list';
import { COLOR_LABELS } from './highlights';

const TYPE_LABELS: [TypeFilter, string][] = [
  ['all', 'Todo'],
  ['highlights', 'Subrayados'],
  ['notes', 'Notas'],
  ['bookmarks', 'Marcadores'],
];

interface AnnotationFiltersProps {
  filter: AnnotationFilter;
  onFilter: (filter: AnnotationFilter) => void;
}

export function AnnotationFilters({ filter, onFilter }: AnnotationFiltersProps) {
  return (
    <div className="annotation-filters">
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
    </div>
  );
}
