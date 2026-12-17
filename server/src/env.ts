import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// .env de la raíz del monorepo (la ruta vale tanto desde src/ como desde dist/)
const envFile = fileURLToPath(new URL("../../.env", import.meta.url));

// No pisa las variables que ya estén definidas en el entorno
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

function readPort(): number {
  const raw = process.env.PORT || "3000";
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT inválido: "${raw}"`);
  }
  return port;
}

export const env = {
  port: readPort(),
};
