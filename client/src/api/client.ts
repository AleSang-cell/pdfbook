import {
  apiErrorSchema,
  sessionSchema,
  type FieldErrors,
  type LoginInput,
  type RegisterInput,
  type Session,
} from '@pdfbook/shared';

export const CONNECTION_ERROR = 'No pudimos conectar con el servidor. Probá de nuevo.';

export class ApiRequestError extends Error {
  constructor(
    /** Estado HTTP, o 0 si no hubo respuesta. */
    readonly status: number,
    message: string,
    readonly fields: FieldErrors = {},
  ) {
    super(message);
  }
}

async function send(path: string, init?: RequestInit) {
  try {
    return await fetch(`/api${path}`, init);
  } catch {
    throw new ApiRequestError(0, CONNECTION_ERROR);
  }
}

interface UploadOptions {
  signal?: AbortSignal;
  /** Recibe la parte ya enviada, de 0 a 1. */
  onProgress?: (progress: number) => void;
}

/** `fetch` no informa el avance de una subida: esta es la única petición con XMLHttpRequest. */
function sendUpload(
  path: string,
  body: FormData,
  accessToken: string | null,
  { signal, onProgress }: UploadOptions,
) {
  return new Promise<Response>((resolve, reject) => {
    signal?.throwIfAborted();

    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal?.addEventListener('abort', abort);

    xhr.upload.onprogress = ({ loaded, total }) => onProgress?.(total > 0 ? loaded / total : 0);
    xhr.onload = () => resolve(new Response(xhr.responseText || null, { status: xhr.status }));
    xhr.onerror = () => reject(new ApiRequestError(0, CONNECTION_ERROR));
    xhr.onabort = () => reject(signal?.reason ?? new ApiRequestError(0, CONNECTION_ERROR));
    xhr.onloadend = () => signal?.removeEventListener('abort', abort);

    xhr.open('POST', `/api${path}`);
    if (accessToken) xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.send(body);
  });
}

async function toError(response: Response) {
  const body = apiErrorSchema.safeParse(await response.json().catch(() => null));
  return body.success
    ? new ApiRequestError(response.status, body.data.message, body.data.fields)
    : new ApiRequestError(response.status, CONNECTION_ERROR);
}

/** Mensaje para mostrar. Los errores que no son de la API son inesperados: van a la consola. */
export function getErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) return error.message;
  console.error(error);
  return 'Ocurrió un error inesperado. Probá de nuevo.';
}

export function createApiClient() {
  // Vive solo en memoria: nunca se guarda en localStorage.
  let accessToken: string | null = null;
  let pendingRefresh: Promise<Session | null> | null = null;
  let handleSessionExpired = () => {};

  async function readSession(response: Response) {
    if (!response.ok) throw await toError(response);
    const session = sessionSchema.parse(await response.json());
    accessToken = session.accessToken;
    return session;
  }

  async function startSession(path: string, input: LoginInput | RegisterInput) {
    const response = await send(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return readSession(response);
  }

  async function requestRefresh() {
    const response = await send('/auth/refresh', { method: 'POST' });
    if (response.status === 401) {
      accessToken = null;
      return null;
    }
    return readSession(response);
  }

  /** Devuelve `null` si no hay sesión. Las llamadas simultáneas comparten la misma petición. */
  function refresh() {
    pendingRefresh ??= requestRefresh().finally(() => {
      pendingRefresh = null;
    });
    return pendingRefresh;
  }

  function sendWithToken(path: string, init?: RequestInit) {
    const headers = new Headers(init?.headers);
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    return send(path, { ...init, headers });
  }

  /** Ante un 401, renueva el token y reintenta una sola vez. */
  async function withRenewal(sendRequest: () => Promise<Response>) {
    const sentToken = accessToken;
    let response = await sendRequest();

    if (response.status === 401) {
      // Si otra petición ya renovó el token, alcanza con reintentar.
      const alreadyRefreshed = accessToken !== null && accessToken !== sentToken;
      if (!alreadyRefreshed && !(await refresh())) {
        handleSessionExpired();
        throw await toError(response);
      }
      response = await sendRequest();
    }

    if (!response.ok) throw await toError(response);
    return response;
  }

  return {
    refresh,
    register: (input: RegisterInput) => startSession('/auth/register', input),
    login: (input: LoginInput) => startSession('/auth/login', input),

    async logout() {
      // Si hay una renovación en curso, su respuesta no puede reabrir la sesión después.
      await pendingRefresh?.catch(() => null);
      const response = await send('/auth/logout', { method: 'POST' });
      if (!response.ok) throw await toError(response);
      accessToken = null;
    },

    /** Petición autenticada. */
    request: (path: string, init?: RequestInit) => withRenewal(() => sendWithToken(path, init)),

    /** Subida autenticada con aviso del avance. Si se cancela, falla con `signal.reason`. */
    upload: (path: string, body: FormData, options: UploadOptions = {}) =>
      withRenewal(() => sendUpload(path, body, accessToken, options)),

    onSessionExpired(handler: () => void) {
      handleSessionExpired = handler;
    },
  };
}

export const api = createApiClient();
