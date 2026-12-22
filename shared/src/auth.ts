import { z } from 'zod';

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

const emailSchema = z
  .string('Ingresá tu email')
  .trim()
  .toLowerCase()
  .max(254, 'El email es demasiado largo')
  .pipe(z.email('Ingresá un email válido'));

export const registerSchema = z.object({
  name: z
    .string('Ingresá tu nombre')
    .trim()
    .min(1, 'Ingresá tu nombre')
    .max(100, 'El nombre no puede tener más de 100 caracteres'),
  email: emailSchema,
  password: z
    .string('Ingresá una contraseña')
    .min(PASSWORD_MIN_LENGTH, `Usá al menos ${PASSWORD_MIN_LENGTH} caracteres`)
    .max(PASSWORD_MAX_LENGTH, `Usá como máximo ${PASSWORD_MAX_LENGTH} caracteres`),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string('Ingresá tu contraseña')
    .min(1, 'Ingresá tu contraseña')
    .max(PASSWORD_MAX_LENGTH, `Usá como máximo ${PASSWORD_MAX_LENGTH} caracteres`),
});

export const userSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
});

/** Respuesta de registro, login y refresh. El refresh token viaja aparte, en la cookie. */
export const sessionSchema = z.object({
  accessToken: z.string(),
  user: userSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type User = z.infer<typeof userSchema>;
export type Session = z.infer<typeof sessionSchema>;
