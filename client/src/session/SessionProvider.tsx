import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api/client';
import { SessionContext, type SessionContextValue, type SessionState } from './session-context';

async function restoreSession(): Promise<SessionState> {
  try {
    const session = await api.refresh();
    return session ? { status: 'authenticated', user: session.user } : { status: 'guest' };
  } catch {
    // El servidor no respondió: no sabemos si hay sesión, así que no mostramos el login.
    return { status: 'unavailable' };
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  useEffect(() => {
    api.onSessionExpired(() => setState({ status: 'guest' }));
    void restoreSession().then(setState);
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      state,
      async register(input) {
        const { user } = await api.register(input);
        setState({ status: 'authenticated', user });
      },
      async login(input) {
        const { user } = await api.login(input);
        setState({ status: 'authenticated', user });
      },
      async logout() {
        await api.logout();
        setState({ status: 'guest' });
      },
      retry() {
        setState({ status: 'loading' });
        void restoreSession().then(setState);
      },
    }),
    [state],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}
