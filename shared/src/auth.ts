import { z } from "zod";

// trim + minúsculas antes de validar: el email llega normalizado al registro y al login
// (la tabla users tiene un CHECK que rechaza mayúsculas)
const emailSchema = z
  .string({ error: "El email es obligatorio" })
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email({ error: "El email no es válido" })
      .max(254, { error: "El email puede tener hasta 254 caracteres" }),
  );

const bodyError = { error: "El cuerpo de la solicitud debe ser un objeto JSON" };

export const registerSchema = z.object(
  {
    name: z
      .string({ error: "El nombre es obligatorio" })
      .trim()
      .min(1, { error: "El nombre es obligatorio" })
      .max(100, { error: "El nombre puede tener hasta 100 caracteres" }),
    email: emailSchema,
    password: z
      .string({ error: "La contraseña es obligatoria" })
      .min(8, { error: "La contraseña tiene que tener al menos 8 caracteres" })
      .max(128, { error: "La contraseña puede tener hasta 128 caracteres" }),
  },
  bodyError,
);

export const loginSchema = z.object(
  {
    email: emailSchema,
    // Sin mínimo: no tiene sentido validar la política de contraseñas al iniciar sesión.
    // El máximo evita hashear entradas enormes.
    password: z
      .string({ error: "La contraseña es obligatoria" })
      .min(1, { error: "La contraseña es obligatoria" })
      .max(128, { error: "La contraseña puede tener hasta 128 caracteres" }),
  },
  bodyError,
);

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

/** Datos del usuario que se pueden mandar al cliente (nunca el hash de la contraseña) */
export type PublicUser = {
  id: string;
  name: string;
  email: string;
  /** Fecha en formato ISO 8601 */
  createdAt: string;
};

export type AuthResponse = {
  accessToken: string;
  user: PublicUser;
};
