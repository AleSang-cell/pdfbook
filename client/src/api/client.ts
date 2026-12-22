import {
  apiErrorSchema,
  sessionSchema,
  type FieldErrors,
  type LoginInput,
  type RegisterInput,
  type Session,
} from '@pdfbook/shared';

const CONNECTION_ERROR = 'No pudimos conectar con el servidor. Probá de nuevo.';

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

async function toError(response: Response) {
  const body = apiErrorSchema.safeParse(await response.json().catch(() => null));
  return body.success
    ? new ApiRequestError(response.status, body.data.message, body.data.fields)
    : new ApiRequestError(response.status, CONNECTION_ERROR);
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

    /** Petición autenticada. Ante un 401, renueva el token y reintenta una sola vez. */
    async request(path: string, init?: RequestInit) {
      const sentToken = accessToken;
      let response = await sendWithToken(path, init);

      if (response.status === 401) {
        // Si otra petición ya renovó el token, alcanza con reintentar.
        const alreadyRefreshed = accessToken !== null && accessToken !== sentToken;
        if (!alreadyRefreshed && !(await refresh())) {
          handleSessionExpired();
          throw await toError(response);
        }
        response = await sendWithToken(path, init);
      }

      if (!response.ok) throw await toError(response);
      return response;
    },

    onSessionExpired(handler: () => void) {
      handleSessionExpired = handler;
    },
  };
}

export const api = createApiClient();
