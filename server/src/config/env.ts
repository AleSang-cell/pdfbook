import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// Raíz del monorepo (la ruta vale tanto desde src/ como desde dist/)
const rootDir = fileURLToPath(new URL("../../../", import.meta.url));
const envFile = path.join(rootDir, ".env");

// No pisa las variables que ya estén definidas en el entorno
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const portError = "es obligatoria y debe ser un puerto entre 1 y 65535";

const envSchema = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: "es obligatoria y debe ser una URL postgres://",
  }),
  PORT: z.coerce.number(portError).int(portError).min(1, portError).max(65535, portError),
  NODE_ENV: z
    .enum(["development", "production", "test"], {
      error: "debe ser development, production o test",
    })
    .default("development"),
  JWT_ACCESS_SECRET: z
    .string({ error: "es obligatoria" })
    .min(32, { error: "debe tener al menos 32 caracteres" }),
  // Formato que acepta jose: número + unidad (s, m, h, d). Ej.: 15m
  ACCESS_TOKEN_TTL: z
    .string()
    .regex(/^\d+[smhd]$/, { error: "debe ser un número seguido de s, m, h o d (ej. 15m)" })
    .default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce
    .number({ error: "debe ser un número de días" })
    .int({ error: "debe ser un número entero de días" })
    .min(1, { error: "debe ser al menos 1" })
    .max(365, { error: "puede ser como mucho 365" })
    .default(30),
  // Intentos por IP cada 15 minutos en /auth/login y /auth/register
  AUTH_RATE_LIMIT_MAX: z.coerce
    .number({ error: "debe ser un número" })
    .int({ error: "debe ser un número entero" })
    .min(1, { error: "debe ser al menos 1" })
    .default(10),
  // Carpeta de PDFs y portadas. Si es relativa, se toma desde la raíz del monorepo
  UPLOADS_DIR: z
    .string()
    .trim()
    .min(1, { error: "no puede estar vacía" })
    .default("uploads")
    .transform((dir) => path.resolve(rootDir, dir)),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Variables de entorno inválidas (revisá el .env de la raíz):");
  for (const issue of result.error.issues) {
    console.error(`  - ${issue.path.join(".")} ${issue.message}`);
  }
  process.exit(1);
}

export const env = result.data;
