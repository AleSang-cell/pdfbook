import type { LoginInput, RegisterInput, User } from '@pdfbook/shared';
import { createContext, use } from 'react';

export type SessionState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'guest' }
  | { status: 'authenticated'; user: User };

export interface SessionContextValue {
  state: SessionState;
  register: (input: RegisterInput) => Promise<void>;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  retry: () => void;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession necesita un SessionProvider');
  return value;
}
