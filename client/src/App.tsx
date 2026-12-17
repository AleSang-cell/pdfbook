import type { HealthResponse } from "@pdfbook/shared";
import { useEffect, useState } from "react";

async function fetchHealth(signal: AbortSignal): Promise<HealthResponse> {
  const res = await fetch("/api/health", { signal });
  // Un 503 también trae un HealthResponse: el server anda, pero la base no
  if (!res.ok && res.status !== 503) throw new Error(`El servidor respondió ${res.status}`);
  return (await res.json()) as HealthResponse;
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetchHealth(controller.signal)
      .then(setHealth)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Error desconocido");
      });

    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>PDFBOOK!</h1>
      {error && <p role="alert">No se pudo conectar con el servidor: {error}</p>}
      {!error && !health && <p>Conectando con el servidor…</p>}
      {health && (
        <dl>
          <dt>Servidor</dt>
          <dd>{health.status}</dd>
          <dt>Base de datos</dt>
          <dd>{health.db}</dd>
          <dt>Hora del servidor</dt>
          <dd>{new Date(health.timestamp).toLocaleString("es-AR")}</dd>
        </dl>
      )}
    </main>
  );
}
