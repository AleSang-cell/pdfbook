import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ApiRequestError } from "../../lib/api";

/** Lo mínimo que se usa de un esquema zod (registerSchema, loginSchema) */
type Schema<T> = {
  safeParse(
    value: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: readonly { path: PropertyKey[]; message: string }[] } };
};

type Options<F extends string, T> = {
  /** Campos en el orden en que aparecen: define cuál recibe el foco si hay errores */
  fields: readonly F[];
  schema: Schema<T>;
  onSubmit: (data: T) => Promise<void>;
};

type FieldErrors<F extends string> = Partial<Record<F, string>>;

/**
 * Estado y envío de los formularios de login y registro: valida con el esquema de shared/,
 * muestra los errores por campo (los del cliente y los del server) y enfoca el primero.
 */
export function useAuthForm<F extends string, T>({ fields, schema, onSubmit }: Options<F, T>) {
  const [values, setValues] = useState(
    () => Object.fromEntries(fields.map((field) => [field, ""])) as Record<F, string>,
  );
  const [errors, setErrors] = useState<FieldErrors<F>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputs = useRef<Partial<Record<F, HTMLInputElement | null>>>({});
  const shouldFocus = useRef(false);

  // Después de renderizar los errores (así el lector de pantalla ya los asocia al campo)
  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    const first = fields.find((field) => errors[field]);
    if (first) inputs.current[first]?.focus();
  }, [errors, fields]);

  const isField = (key: PropertyKey | undefined): key is F =>
    typeof key === "string" && (fields as readonly string[]).includes(key);

  function showFieldErrors(next: FieldErrors<F>) {
    shouldFocus.current = true;
    setErrors(next);
  }

  const onChange = (field: F) => (event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    setValues((current) => ({ ...current, [field]: value }));
    // El error de un campo se borra apenas se lo corrige
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);

    const result = schema.safeParse(values);
    if (!result.success) {
      const next: FieldErrors<F> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (isField(field)) next[field] ??= issue.message;
      }
      showFieldErrors(next);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(result.data);
    } catch (error) {
      if (!(error instanceof ApiRequestError)) throw error;
      const { code, message, details } = error.error;
      const next: FieldErrors<F> = {};
      for (const [field, messages] of Object.entries(details ?? {})) {
        if (isField(field) && messages[0]) next[field] = messages[0];
      }
      const emailField = "email";
      if (code === "EMAIL_TAKEN" && isField(emailField)) next[emailField] = message;

      if (Object.keys(next).length > 0) showFieldErrors(next);
      else setFormError(message);
    } finally {
      setSubmitting(false);
    }
  }

  const inputRef = (field: F) => (element: HTMLInputElement | null) => {
    inputs.current[field] = element;
  };

  return { values, errors, formError, submitting, onChange, handleSubmit, inputRef };
}
