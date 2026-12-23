import type { User } from '@pdfbook/shared';
import { useState } from 'react';
import { Library } from '../library/Library';
import { useSession } from '../session/session-context';

export function LibraryScreen({ user }: { user: User }) {
  const { logout } = useSession();
  const [isLeaving, setIsLeaving] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function handleLogout() {
    setIsLeaving(true);
    setHasError(false);
    try {
      await logout();
    } catch {
      setHasError(true);
      setIsLeaving(false);
    }
  }

  return (
    <>
      <header className="top-bar">
        <span className="brand">PDFBOOK!</span>
        <div className="top-bar-session">
          {hasError && (
            <span className="error" role="alert">
              No pudimos cerrar la sesión. Probá de nuevo.
            </span>
          )}
          <span className="muted">{user.name}</span>
          <button
            className="button"
            type="button"
            disabled={isLeaving}
            onClick={() => void handleLogout()}
          >
            Cerrar sesión
          </button>
        </div>
      </header>
      <main className="library">
        <h1>Biblioteca</h1>
        <Library />
      </main>
    </>
  );
}
