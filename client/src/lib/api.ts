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

/** Convierte una respuesta de error (ya leída como JSON, o null) en ApiRequestError */
function toApiRequestError(status: number, body: unknown): ApiRequestError {
  if (isApiError(body)) return new ApiRequestError(status, body.error);
  return new ApiRequestError(status, {
    code: "INTERNAL_ERROR",
    message: "Ocurrió un error inesperado. Probá de nuevo más tarde",
  });
}

const networkError = () =>
  new ApiRequestError(0, {
    code: "NETWORK_ERROR",
    message: "No se pudo conectar con el servidor. Revisá tu conexión",
  });

export const isAbortError = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function buildHeaders(token: string | null, extra?: Record<string, string>) {
  const headers: Record<string, string> = { Accept: "application/json", ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** Un pedido, sin reintentos. Devuelve la respuesta si es 2xx; si no, ApiRequestError */
async function send(path: string, options: ApiFetchOptions, token: string | null) {
  const { json, headers: extraHeaders, ...init } = options;
  const headers = buildHeaders(token, extraHeaders);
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
    if (isAbortError(error)) throw error;
    throw networkError();
  }

  if (!res.ok) throw toApiRequestError(res.status, await res.json().catch(() => null));
  return res;
}

async function request<T>(path: string, options: ApiFetchOptions, token: string | null) {
  const res = await send(path, options, token);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Como request(), pero lee el cuerpo como Blob (portadas, archivos) */
async function requestBlob(path: string, options: ApiFetchOptions, token: string | null) {
  // Los errores igual llegan como JSON; el Accept solo dice que el éxito no lo es
  const res = await send(
    path,
    { ...options, headers: { Accept: "*/*", ...options.headers } },
    token,
  );
  try {
    return await res.blob();
  } catch (error) {
    // La conexión se cortó a mitad del cuerpo
    if (isAbortError(error)) throw error;
    throw networkError();
  }
}

export type ApiUploadOptions = {
  /** Fracción subida, de 0 a 1 */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};

const uploadAbortError = () => new DOMException("Se canceló la subida", "AbortError");

/**
 * Un POST multipart con XMLHttpRequest, sin reintentos: fetch no informa el progreso de
 * subida. Mismas reglas que request(): prefijo, Bearer, errores como ApiRequestError.
 */
function uploadRequest<T>(
  path: string,
  formData: FormData,
  options: ApiUploadOptions,
  token: string | null,
): Promise<T> {
  const { onProgress, signal } = options;
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(uploadAbortError());
      return;
    }

    const xhr = new XMLHttpRequest();
    const onAbortSignal = () => xhr.abort();
    const settle = (fn: () => void) => {
      signal?.removeEventListener("abort", onAbortSignal);
      fn();
    };

    xhr.open("POST", `${API_PREFIX}${path}`);
    // Sin Content-Type: el navegador lo arma con el boundary del multipart.
    // withCredentials queda en false: en el mismo origen XHR ya manda las cookies
    for (const [name, value] of Object.entries(buildHeaders(token))) {
      xhr.setRequestHeader(name, value);
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () =>
      settle(() => {
        const body = parseJson(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve((xhr.status === 204 ? undefined : body) as T);
        } else {
          reject(toApiRequestError(xhr.status, body));
        }
      });
    xhr.onerror = () => settle(() => reject(networkError()));
    xhr.ontimeout = xhr.onerror;
    xhr.onabort = () => settle(() => reject(uploadAbortError()));
    signal?.addEventListener("abort", onAbortSignal, { once: true });
    xhr.send(formData);
  });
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
 * Ejecuta un pedido con el access token. Si responde 401, renueva la sesión una vez y
 * reintenta una vez; si no se puede renovar, cierra la sesión local.
 */
async function withSessionRetry<T>(
  path: string,
  send: (token: string | null) => Promise<T>,
): Promise<T> {
  const tokenUsed = accessToken;
  try {
    return await send(tokenUsed);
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
    return send(accessToken);
  }
}

/** Llamada a la API con el access token (con un refresh y un reintento ante un 401) */
export function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  return withSessionRetry(path, (token) => request<T>(path, options, token));
}

/**
 * Pide un binario (ej. una portada) con las mismas reglas que apiFetch: Bearer, un refresh y
 * un reintento ante un 401, y errores como ApiRequestError.
 */
export function apiFetchBlob(path: string, options: ApiFetchOptions = {}): Promise<Blob> {
  return withSessionRetry(path, (token) => requestBlob(path, options, token));
}

/**
 * Sube un multipart/form-data informando el progreso. Mismas reglas que apiFetch; ante un
 * 401 vuelve a mandar el FormData entero (el progreso arranca de nuevo desde 0).
 * Si se cancela con signal, rechaza con un DOMException AbortError.
 */
export function apiUpload<T>(
  path: string,
  formData: FormData,
  options: ApiUploadOptions = {},
): Promise<T> {
  return withSessionRetry(path, (token) => uploadRequest<T>(path, formData, options, token));
}
