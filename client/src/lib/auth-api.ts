import type { AuthResponse, LoginInput, PublicUser, RegisterInput } from "@pdfbook/shared";
import { apiFetch, setAccessToken, withAuthLock } from "./api";

export async function loginRequest(input: LoginInput): Promise<PublicUser> {
  const session = await apiFetch<AuthResponse>("/auth/login", { method: "POST", json: input });
  setAccessToken(session.accessToken);
  return session.user;
}

export async function registerRequest(input: RegisterInput): Promise<PublicUser> {
  const session = await apiFetch<AuthResponse>("/auth/register", { method: "POST", json: input });
  setAccessToken(session.accessToken);
  return session.user;
}

/**
 * Cierra la sesión en el server. Usa el mismo lock que el refresh: si otra pestaña está
 * renovando, espera, y así revoca la cookie vigente y no una que ya fue reemplazada.
 */
export async function logoutRequest(): Promise<void> {
  try {
    await withAuthLock(() => apiFetch<void>("/auth/logout", { method: "POST" }));
  } finally {
    setAccessToken(null);
  }
}
