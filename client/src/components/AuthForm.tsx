import type { ValidationResult } from '@pdfbook/shared';
import type { ReactNode } from 'react';
import { Form, type Field } from './Form';

interface AuthFormProps<T> {
  title: string;
  submitLabel: string;
  fields: Field[];
  validate: (input: unknown) => ValidationResult<T>;
  onSubmit: (values: T) => Promise<void>;
  footer: ReactNode;
}

export function AuthForm<T>({ title, footer, ...form }: AuthFormProps<T>) {
  return (
    <main className="narrow-screen">
      <h1>{title}</h1>
      <Form {...form} />
      <p className="muted">{footer}</p>
    </main>
  );
}
