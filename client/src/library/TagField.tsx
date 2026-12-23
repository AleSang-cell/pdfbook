import { MAX_TAGS_PER_BOOK, TAG_MAX_LENGTH, type Tag } from '@pdfbook/shared';
import { useEffect, useId, useRef, useState } from 'react';
import { fetchTags } from '../api/tags';
import { Icon } from '../components/Icon';
import { addTag, isFull, removeTag, suggestTags, type TagDraft } from './tag-draft';

interface TagFieldProps {
  draft: TagDraft;
  isDisabled: boolean;
  onChange: (draft: TagDraft) => void;
}

export function TagField({ draft, isDisabled, onChange }: TagFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [tags, setTags] = useState<Tag[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetchTags(controller.signal).then(
      (loaded) => {
        if (!controller.signal.aborted) setTags(loaded);
      },
      (error: unknown) => {
        // Solo faltan las sugerencias: se pueden escribir igual.
        if (!controller.signal.aborted) console.error(error);
      },
    );
    return () => controller.abort();
  }, []);

  const suggestions = isFull(draft) ? [] : suggestTags(draft, tags);

  function change(next: TagDraft) {
    onChange(next);
    // El botón que se tocó desaparece.
    input.current?.focus();
  }

  return (
    <div className="field">
      <label htmlFor={id}>Etiquetas (opcional)</label>
      {draft.names.length > 0 && (
        <ul className="tag-list" aria-label="Etiquetas del libro">
          {draft.names.map((name) => (
            <li key={name}>
              <span>{name}</span>
              <button
                type="button"
                aria-label={`Quitar ${name}`}
                disabled={isDisabled}
                onClick={() => change(removeTag(draft, name))}
              >
                <Icon>
                  <path d="m6 6 8 8M14 6l-8 8" />
                </Icon>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        id={id}
        type="text"
        autoComplete="off"
        maxLength={TAG_MAX_LENGTH}
        value={draft.text}
        readOnly={isDisabled || isFull(draft)}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange({ ...draft, text: event.target.value })}
        onKeyDown={(event) => {
          // Vacío, Enter guarda el formulario. Y con un método de entrada, confirma la palabra.
          if (event.key !== 'Enter' || event.nativeEvent.isComposing || !draft.text.trim()) return;
          event.preventDefault();
          change(addTag(draft, draft.text, tags));
        }}
      />
      <p id={`${id}-hint`} className="field-hint muted">
        {isFull(draft)
          ? `Llegaste al máximo de ${MAX_TAGS_PER_BOOK} etiquetas.`
          : 'Enter agrega la etiqueta.'}
      </p>
      {suggestions.length > 0 && (
        <div className="tag-suggestions" role="group" aria-label="Tus etiquetas">
          {suggestions.map(({ id: tagId, name }) => (
            <button
              key={tagId}
              type="button"
              aria-label={`Agregar ${name}`}
              disabled={isDisabled}
              onClick={() => change(addTag(draft, name, tags))}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
