import { API_ERROR_CODES, type ApiError, type AuthResponse } from "@pdfbook/shared";

/** Error de una llamada a la API, siempre con el formato ApiError del server */
export class ApiRequestError extends Error {
  constructor(
    /** Status HTTP; 0 si no hubo respuesta (sin conexión) */
    readonly status: number,
    readonly error: ApiError["error"],
  ) {
    super(error.message);
    this.name = "ApiRequestError";
  }
}

export type ApiFetchOptions = Omit<RequestInit, "body" | "headers" | "credentials"> & {
  /** Se manda como JSON */
  json?: unknown;
  headers?: Record<string, string>;
};

const API_PREFIX = "/api";
const REFRESH_LOCK = "pdfbook-auth-refresh";
// En estas un 401 es la respuesta esperada (credenciales o sesión inválidas), no un token vencido
const NO_REFRESH_PATHS = new Set(["/auth/login", "/auth/register", "/auth/refresh"]);

// El access token vive solo en memoria: nunca en localStorage ni sessionStorage
let accessToken: string | null = null;
let refreshInFlight: Promise<AuthResponse | null> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** Lo registra el AuthProvider: se llama cuando la sesión venció y no se pudo renovar */
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

function isApiError(value: unknown): value is ApiError {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const { error } = value;
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    "message" in error &&
    typeof error.message === "string" &&
    (API_ERROR_CODES as readonly unknown[]).includes(error.code)
  );
}

async function toApiRequestError(res: Response): Promise<ApiRequestError> {
  const body: unknown = await res.json().catch(() => null);
  if (isApiError(body)) return new ApiRequestError(res.status, body.error);
  return new ApiRequestError(res.status, {
    code: "INTERNAL_ERROR",
    message: "Ocurrió un error inesperado. Probá de nuevo más tarde",
  });
}

/** Un pedido, sin reintentos */
async function request<T>(path: string, options: ApiFetchOptions, token: string | null) {
  const { json, headers: extraHeaders, ...init } = options;
  const headers: Record<string, string> = { Accept: "application/json", ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`${API_PREFIX}${path}`, {
      ...init,
      headers,
      body: json === undefined ? undefined : JSON.stringify(json),
      // Manda y recibe la cookie del refresh token (el server está detrás del proxy de Vite)
      credentials: "same-origin",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiRequestError(0, {
      code: "NETWORK_ERROR",
      message: "No se pudo conectar con el servidor. Revisá tu conexión",
    });
  }

  if (!res.ok) throw await toApiRequestError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/**
 * Ejecuta fn con un lock compartido entre pestañas: los refresh (y el logout) nunca corren
 * a la vez, y cada uno usa la cookie que dejó el anterior. El server toma dos refresh con
 * la misma cookie como robo del token y cierra todas las sesiones.
 */
export function withAuthLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator === "undefined" || !navigator.locks) return fn();
  return navigator.locks.request(REFRESH_LOCK, fn);
}

async function doRefresh(): Promise<AuthResponse | null> {
  try {
    const session = await request<AuthResponse>("/auth/refresh", { method: "POST" }, null);
    accessToken = session.accessToken;
    return session;
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) {
      accessToken = null;
      return null;
    }
    throw error;
  }
}

/**
 * Renueva la sesión con la cookie. Devuelve null si no hay sesión válida.
 * Si ya hay un refresh en curso en esta pestaña devuelve esa misma promesa (así también
 * el doble efecto de StrictMode hace un solo pedido); entre pestañas los ordena el lock.
 */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshInFlight ??= withAuthLock(doRefresh).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

function expireSession() {
  accessToken = null;
  onSessionExpired?.();
}

/**
 * Llamada a la API con el access token. Si responde 401, renueva la sesión una vez y
 * reintenta una vez; si no se puede renovar, cierra la sesión local.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const tokenUsed = accessToken;
  try {
    return await request<T>(path, options, tokenUsed);
  } catch (error) {
    const pathname = path.split("?")[0] ?? path;
    if (!(error instanceof ApiRequestError) || error.status !== 401) throw error;
    if (NO_REFRESH_PATHS.has(pathname)) throw error;

    // Si otra llamada ya renovó el token mientras tanto, alcanza con reintentar
    if (accessToken === tokenUsed) {
      const session = await refreshSession();
      if (!session) {
        expireSession();
        throw error;
      }
    }
    if (!accessToken) throw error;
    return request<T>(path, options, accessToken);
  }
}
