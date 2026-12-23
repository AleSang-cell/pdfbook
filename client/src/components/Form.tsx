import type { FieldErrors, ValidationResult } from '@pdfbook/shared';
import { useId, useState, type ReactNode, type SubmitEvent } from 'react';
import { ApiRequestError, getErrorMessage } from '../api/client';

export interface Field {
  name: string;
  label: string;
  type: 'text' | 'email' | 'password';
  autoComplete: string;
  defaultValue?: string;
}

interface FormProps<T> {
  submitLabel: string;
  fields: Field[];
  validate: (input: unknown) => ValidationResult<T>;
  onSubmit: (values: T) => Promise<void>;
  /** Contenido entre los campos y los botones. */
  children?: ReactNode;
  /** Botones que van antes del de enviar. */
  actions?: ReactNode;
}

export function Form<T>({
  submitLabel,
  fields,
  validate,
  onSubmit,
  children,
  actions,
}: FormProps<T>) {
  const formId = useId();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const form = event.currentTarget;
    const result = validate(Object.fromEntries(new FormData(form)));
    setFormError(null);
    setFieldErrors(result.success ? {} : result.fields);
    if (!result.success) {
      const firstInvalid = fields.find(({ name }) => result.fields[name]);
      if (firstInvalid) form.querySelector<HTMLInputElement>(`[name="${firstInvalid.name}"]`)?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(result.data);
    } catch (error) {
      setFormError(getErrorMessage(error));
      if (error instanceof ApiRequestError) setFieldErrors(error.fields);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="form" onSubmit={(event) => void handleSubmit(event)} noValidate>
      {fields.map(({ name, label, type, autoComplete, defaultValue }, index) => {
        const id = `${formId}-${name}`;
        const error = fieldErrors[name]?.[0];
        return (
          <div className="field" key={name}>
            <label htmlFor={id}>{label}</label>
            <input
              id={id}
              name={name}
              type={type}
              autoComplete={autoComplete}
              defaultValue={defaultValue}
              autoFocus={index === 0}
              readOnly={isSubmitting}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
            />
            {error && (
              <p className="error" id={`${id}-error`}>
                {error}
              </p>
            )}
          </div>
        );
      })}
      {children}
      {formError && (
        <p className="error" role="alert">
          {formError}
        </p>
      )}
      <div className="form-actions">
        {actions}
        <button className="button primary" type="submit" disabled={isSubmitting}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
