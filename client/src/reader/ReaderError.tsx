import { Link } from 'react-router';

interface ReaderErrorProps {
  message: string;
  onRetry?: () => void;
}

export function ReaderError({ message, onRetry }: ReaderErrorProps) {
  return (
    <main className="library-message">
      <div role="alert">
        <p>No pudimos abrir el libro</p>
        <p className="muted">{message}</p>
      </div>
      {onRetry && (
        <button className="button primary" type="button" onClick={onRetry}>
          Reintentar
        </button>
      )}
      <Link className="button" to="/library">
        Volver a la biblioteca
      </Link>
    </main>
  );
}
