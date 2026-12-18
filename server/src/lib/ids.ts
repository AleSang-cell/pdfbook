import { notFound } from "./http-error.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

/**
 * Id de un parámetro de ruta (en minúsculas, como los devuelve PostgreSQL).
 * Si no es un UUID responde 404, igual que un recurso que no existe: así no llega a la base.
 */
export function parseIdParam(value: unknown): string {
  if (!isUuid(value)) throw notFound();
  return value.toLowerCase();
}
