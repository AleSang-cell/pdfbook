import { useSession } from '../session/session-context';

export function UnavailableScreen() {
  const { retry } = useSession();

  return (
    <main className="narrow-screen">
      <h1>No pudimos conectar con el servidor</h1>
      <p className="muted">Fijate que esté levantado y probá de nuevo.</p>
      <button className="button primary" type="button" onClick={retry}>
        Reintentar
      </button>
    </main>
  );
}
