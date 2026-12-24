import type { User } from '@pdfbook/shared';
import { useState } from 'react';
import { Library } from '../library/Library';
import { useSession } from '../session/session-context';

interface LibraryScreenProps {
  user: User;
  tagId: string | null;
  onTagChange: (tagId: string | null) => void;
}

export function LibraryScreen({ user, tagId, onTagChange }: LibraryScreenProps) {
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
            className="link-button plain"
            type="button"
            disabled={isLeaving}
            onClick={() => void handleLogout()}
          >
            Cerrar sesión
          </button>
        </div>
      </header>
      <main className="library">
        <Library tagId={tagId} onTagChange={onTagChange} />
      </main>
    </>
  );
}
