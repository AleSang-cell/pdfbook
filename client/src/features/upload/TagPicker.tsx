import { TAG_NAME_MAX } from "@pdfbook/shared";
import { useState, type KeyboardEvent } from "react";
import { TextField } from "../../components/TextField";
import { addTagByName, removeNewTag, toggleTag, type TagSelection } from "./tag-selection";
import type { TagsState } from "./use-upload-flow";
import styles from "./upload.module.css";

type TagPickerProps = {
  tags: TagsState;
  selection: TagSelection;
  onChange: (selection: TagSelection) => void;
  disabled?: boolean;
};

export function TagPicker({ tags, selection, onChange, disabled }: TagPickerProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>();
  const existing = tags.status === "ready" ? tags.tags : [];

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    // Enter agrega la etiqueta; no envía el formulario
    event.preventDefault();
    const result = addTagByName(selection, existing, name);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onChange(result.selection);
    setName("");
  }

  return (
    <fieldset className={styles.tags} disabled={disabled}>
      <legend className={styles.legend}>Etiquetas</legend>
      {tags.status === "loading" && <p className={styles.muted}>Cargando tus etiquetas…</p>}
      {tags.status === "error" && (
        <p className={styles.muted}>
          No se pudieron cargar tus etiquetas. Igual podés agregar nuevas.
        </p>
      )}
      {(existing.length > 0 || selection.newNames.length > 0) && (
        <ul className={styles.chips}>
          {existing.map((tag) => {
            const selected = selection.selectedIds.includes(tag.id);
            return (
              <li key={tag.id}>
                <button
                  type="button"
                  className={styles.chip}
                  aria-pressed={selected}
                  onClick={() => onChange(toggleTag(selection, tag.id))}
                >
                  {tag.name}
                </button>
              </li>
            );
          })}
          {selection.newNames.map((newName) => (
            <li key={`new-${newName}`} className={`${styles.chip} ${styles.chipNew}`}>
              {newName}
              <span className={styles.badge}>nueva</span>
              <button
                type="button"
                className={styles.chipRemove}
                onClick={() => onChange(removeNewTag(selection, newName))}
              >
                <span aria-hidden="true">×</span>
                <span className="visually-hidden">Quitar la etiqueta {newName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <TextField
        label="Nueva etiqueta"
        hint="Escribila y apretá Enter. Se crea al subir el libro."
        value={name}
        maxLength={TAG_NAME_MAX}
        autoComplete="off"
        error={error}
        onChange={(event) => {
          setName(event.target.value);
          setError(undefined);
        }}
        onKeyDown={handleKeyDown}
      />
    </fieldset>
  );
}
