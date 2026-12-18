import type { LoginInput, PublicUser, RegisterInput } from "@pdfbook/shared";
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router";
import { refreshSession, setAccessToken, setSessionExpiredHandler } from "../lib/api";
import { loginRequest, logoutRequest, registerRequest } from "../lib/auth-api";
import { clearCovers } from "../lib/cover-cache";
import { AuthContext, type AuthContextValue, type AuthStatus } from "./auth-context";

type SessionState = { status: AuthStatus; user: PublicUser | null };

/** Mensajes entre pestañas del mismo navegador */
type AuthMessage = { type: "login"; userId: string } | { type: "logout" };

const CHANNEL_NAME = "pdfbook-auth";
const ANONYMOUS: SessionState = { status: "anonymous", user: null };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ status: "loading", user: null });
  // Para leer el estado actual desde el listener del BroadcastChannel
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const navigate = useNavigate();

  // Cierra la sesión local y navega en la MISMA transición: React Router aplica la navegación
  // dentro de startTransition, así que si la sesión cambiara antes, RequireAuth vería
  // "anonymous" todavía en /library y redirigiría a /login en vez de a destination
  const endSession = useCallback(
    (destination: string) => {
      setAccessToken(null);
      // Las portadas del usuario no quedan en memoria para el próximo que entre en la pestaña
      clearCovers();
      startTransition(() => {
        setSession(ANONYMOUS);
        void navigate(destination, { replace: true });
      });
    },
    [navigate],
  );

  const authenticate = useCallback((user: PublicUser) => {
    setSession({ status: "authenticated", user });
  }, []);

  // Recupera la sesión con la cookie. En StrictMode el efecto corre dos veces, pero las dos
  // esperan la misma promesa de refreshSession: un solo pedido.
  useEffect(() => {
    let active = true;
    refreshSession()
      .then((restored) => {
        if (active)
          setSession(restored ? { status: "authenticated", user: restored.user } : ANONYMOUS);
      })
      .catch(() => {
        // Sin conexión con el server: se muestra la app sin sesión
        if (active) setSession(ANONYMOUS);
      });
    return () => {
      active = false;
    };
  }, []);

  // Si una llamada recibe 401 y el refresh falla, la sesión venció: al login
  useEffect(() => {
    setSessionExpiredHandler(() => endSession("/login"));
    return () => setSessionExpiredHandler(null);
  }, [endSession]);

  // Sincronización entre pestañas
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = channel;

    channel.onmessage = (event: MessageEvent<AuthMessage>) => {
      const message = event.data;
      if (message.type === "logout") {
        if (sessionRef.current.status === "anonymous") setAccessToken(null);
        else endSession("/");
        return;
      }
      const current = sessionRef.current;
      if (current.status === "authenticated" && current.user?.id === message.userId) return;
      // Entró otro usuario desde otra pestaña: las portadas del anterior no le corresponden
      clearCovers();
      // La cookie nueva ya está en el navegador: se renueva con ella (bajo el lock)
      refreshSession()
        .then((restored) =>
          setSession(restored ? { status: "authenticated", user: restored.user } : ANONYMOUS),
        )
        .catch(() => undefined);
    };

    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [endSession]);

  const broadcast = useCallback((message: AuthMessage) => {
    channelRef.current?.postMessage(message);
  }, []);

  const login = useCallback(
    async (input: LoginInput) => {
      const user = await loginRequest(input);
      authenticate(user);
      broadcast({ type: "login", userId: user.id });
    },
    [authenticate, broadcast],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const user = await registerRequest(input);
      authenticate(user);
      broadcast({ type: "login", userId: user.id });
    },
    [authenticate, broadcast],
  );

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      // Aunque el server no responda, la sesión local se cierra igual
    }
    endSession("/");
    broadcast({ type: "logout" });
  }, [broadcast, endSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ ...session, login, register, logout }),
    [session, login, register, logout],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
