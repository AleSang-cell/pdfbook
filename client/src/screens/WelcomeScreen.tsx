import { Link } from 'react-router';
import { BookSpines } from '../components/BookSpines';

export function WelcomeScreen() {
  return (
    <main className="narrow-screen">
      <BookSpines />
      <div className="welcome-title">
        <h1 className="brand">PDFBOOK!</h1>
        <p className="muted">Tu biblioteca para leer y estudiar PDFs.</p>
      </div>
      <div className="actions">
        <Link className="button primary" to="/register">
          Crear cuenta
        </Link>
        <Link className="button" to="/login">
          Entrar
        </Link>
      </div>
    </main>
  );
}
