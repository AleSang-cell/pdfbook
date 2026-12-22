import { Link } from 'react-router';

export function WelcomeScreen() {
  return (
    <main className="narrow-screen">
      <h1 className="brand">PDFBOOK!</h1>
      <p className="muted">Tu biblioteca para leer y estudiar PDFs.</p>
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
