import type { FieldErrors, ValidationResult } from '@pdfbook/shared';
import { useState, type ReactNode, type SubmitEvent } from 'react';
import { ApiRequestError } from '../api/client';

interface Field {
  name: string;
  label: string;
  type: 'text' | 'email' | 'password';
  autoComplete: string;
}

interface AuthFormProps<T> {
  title: string;
  submitLabel: string;
  fields: Field[];
  validate: (input: unknown) => ValidationResult<T>;
  onSubmit: (values: T) => Promise<void>;
  footer: ReactNode;
}

export function AuthForm<T>({
  title,
  submitLabel,
  fields,
  validate,
  onSubmit,
  footer,
}: AuthFormProps<T>) {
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
      if (firstInvalid) form.querySelector<HTMLInputElement>(`#${firstInvalid.name}`)?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(result.data);
    } catch (error) {
      if (error instanceof ApiRequestError) {
        setFormError(error.message);
        setFieldErrors(error.fields);
      } else {
        console.error(error);
        setFormError('Ocurrió un error inesperado. Probá de nuevo.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="narrow-screen">
      <h1>{title}</h1>
      <form onSubmit={(event) => void handleSubmit(event)} noValidate>
        {fields.map(({ name, label, type, autoComplete }, index) => {
          const error = fieldErrors[name]?.[0];
          return (
            <div className="field" key={name}>
              <label htmlFor={name}>{label}</label>
              <input
                id={name}
                name={name}
                type={type}
                autoComplete={autoComplete}
                autoFocus={index === 0}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${name}-error` : undefined}
              />
              {error && (
                <p className="error" id={`${name}-error`}>
                  {error}
                </p>
              )}
            </div>
          );
        })}
        {formError && (
          <p className="error" role="alert">
            {formError}
          </p>
        )}
        <button className="button primary" type="submit" disabled={isSubmitting}>
          {submitLabel}
        </button>
      </form>
      <p className="muted">{footer}</p>
    </main>
  );
}
