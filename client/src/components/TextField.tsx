import { useId, useState, type InputHTMLAttributes, type Ref } from "react";
import styles from "./TextField.module.css";

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  error?: string;
  /** Texto de ayuda debajo del campo (ej. requisitos de la contraseña) */
  hint?: string;
  ref?: Ref<HTMLInputElement>;
  /** Agrega el botón para mostrar u ocultar el texto (contraseñas) */
  revealable?: boolean;
};

export function TextField({
  label,
  error,
  hint,
  ref,
  revealable,
  type,
  ...inputProps
}: TextFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;
  const [revealed, setRevealed] = useState(false);

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.control}>
        <input
          {...inputProps}
          ref={ref}
          id={id}
          type={revealable && revealed ? "text" : type}
          className={styles.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        {revealable && (
          <button
            type="button"
            className={styles.reveal}
            onClick={() => setRevealed((value) => !value)}
            aria-controls={id}
            aria-pressed={revealed}
          >
            {revealed ? "Ocultar" : "Mostrar"}
            <span className="visually-hidden"> contraseña</span>
          </button>
        )}
      </div>
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
