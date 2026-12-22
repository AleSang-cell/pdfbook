import { z } from 'zod';

/** Mensajes de error de cada campo. */
export type FieldErrors = Record<string, string[] | undefined>;

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; fields: FieldErrors };

export function validate<T>(schema: z.ZodType<T>, input: unknown): ValidationResult<T> {
  const result = schema.safeParse(input);
  if (result.success) return result;
  return { success: false, fields: z.flattenError(result.error).fieldErrors as FieldErrors };
}
