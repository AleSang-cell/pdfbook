import type { TagUse } from './tag-filter';

interface TagFilterProps {
  /** Las que tiene algún libro. */
  tags: TagUse[];
  /** `null` muestra todos los libros. */
  activeId: string | null;
  onChange: (tagId: string | null) => void;
  onManage: () => void;
}

export function TagFilter({ tags, activeId, onChange, onManage }: TagFilterProps) {
  return (
    <div className="tag-filter">
      {tags.length > 0 && (
        <div className="tag-filter-options" role="group" aria-label="Filtrar por etiqueta">
          <button
            className="filter-option"
            type="button"
            aria-pressed={activeId === null}
            onClick={() => onChange(null)}
          >
            Todos
          </button>
          {tags.map(({ id, name }) => (
            <button
              key={id}
              className="filter-option"
              type="button"
              title={name}
              aria-pressed={id === activeId}
              // Tocarla de nuevo la quita.
              onClick={() => onChange(id === activeId ? null : id)}
            >
              <span>{name}</span>
            </button>
          ))}
        </div>
      )}
      <button className="link-button" type="button" onClick={onManage}>
        Administrar etiquetas
      </button>
    </div>
  );
}
