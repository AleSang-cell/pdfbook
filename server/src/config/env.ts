import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// .env de la raíz del monorepo (la ruta vale tanto desde src/ como desde dist/)
const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));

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
