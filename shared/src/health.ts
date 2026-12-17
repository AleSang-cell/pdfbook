export type HealthResponse = {
  /** El server está respondiendo */
  status: "ok";
  /** Estado de la conexión con PostgreSQL */
  db: "ok" | "error";
  /** Fecha en formato ISO 8601 */
  timestamp: string;
};
