import { Link } from 'react-router';

interface ReaderBarProps {
  title: string;
  currentPage: number;
  pageCount: number;
}

export function ReaderBar({ title, currentPage, pageCount }: ReaderBarProps) {
  return (
    <header className="reader-bar">
      <div className="reader-heading">
        <Link className="icon-button" to="/library" aria-label="Volver a la biblioteca">
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="m12.5 4-6 6 6 6" />
          </svg>
        </Link>
        <h1 title={title}>{title}</h1>
      </div>
      <p className="muted">
        Página {currentPage} de {pageCount}
      </p>
    </header>
  );
}
