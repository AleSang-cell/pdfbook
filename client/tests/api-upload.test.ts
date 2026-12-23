import type { Session } from '@pdfbook/shared';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApiClient } from '../src/api/client';

function session(accessToken: string): Session {
  return {
    accessToken,
    user: { id: '2a69c91d-3f44-49ce-827e-92c0a1444b65', name: 'Ana', email: 'ana@example.com' },
  };
}

let uploads: FakeRequest[];
let refreshStatus: number;
let onRefresh: () => void;

/** Subida simulada: cada test decide cuándo y cómo termina. */
class FakeRequest {
  upload: { onprogress?: (event: { loaded: number; total: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  onloadend?: () => void;
  method = '';
  url = '';
  status = 0;
  responseText = '';
  token: string | null = null;
  body: unknown;

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    if (name === 'Authorization') this.token = value.replace('Bearer ', '');
  }
  send(body: unknown) {
    this.body = body;
    uploads.push(this);
  }
  abort() {
    this.onabort?.();
    this.onloadend?.();
  }
  respond(status: number, body: unknown) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
    this.onloadend?.();
  }
}

beforeEach(() => {
  uploads = [];
  refreshStatus = 200;
  onRefresh = () => {};
  vi.stubGlobal('XMLHttpRequest', FakeRequest);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/auth/login') return Response.json(session('inicial'));
      onRefresh();
      return refreshStatus === 200
        ? Response.json(session('renovado'))
        : Response.json({ message: 'Error' }, { status: refreshStatus });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function startUpload() {
  const client = createApiClient();
  const onExpired = vi.fn();
  client.onSessionExpired(onExpired);
  await client.login({ email: 'ana@example.com', password: 'una-clave-larga' });

  const controller = new AbortController();
  const onProgress = vi.fn();
  const body = new FormData();
  const result = client.upload('/books', body, { signal: controller.signal, onProgress });
  // Evita un aviso de rechazo sin manejar antes de que el test lo revise.
  result.catch(() => {});
  return { result, body, controller, onProgress, onExpired };
}

const waitForUpload = (count: number) => vi.waitFor(() => expect(uploads).toHaveLength(count));
const unauthorized = { message: 'Tenés que iniciar sesión' };

test('sube con el access token e informa el avance', async () => {
  const { result, body, onProgress } = await startUpload();
  const [upload] = uploads;

  upload!.upload.onprogress?.({ loaded: 25, total: 100 });
  upload!.respond(201, { id: 1 });

  expect(await (await result).json()).toEqual({ id: 1 });
  expect(upload).toMatchObject({ method: 'POST', url: '/api/books', token: 'inicial', body });
  expect(onProgress).toHaveBeenCalledExactlyOnceWith(0.25);
});

test('ante un 401 renueva el token y vuelve a subir', async () => {
  const { result, body } = await startUpload();

  uploads[0]!.respond(401, unauthorized);
  await waitForUpload(2);
  uploads[1]!.respond(201, {});

  expect((await result).status).toBe(201);
  expect(uploads[1]).toMatchObject({ token: 'renovado', body });
});

test('reintenta una sola vez', async () => {
  const { result } = await startUpload();

  uploads[0]!.respond(401, unauthorized);
  await waitForUpload(2);
  uploads[1]!.respond(401, unauthorized);

  await expect(result).rejects.toMatchObject({ status: 401 });
  expect(uploads).toHaveLength(2);
});

test('avisa que la sesión venció si no puede renovarla', async () => {
  const { result, onExpired } = await startUpload();
  refreshStatus = 401;

  uploads[0]!.respond(401, unauthorized);

  await expect(result).rejects.toMatchObject({ status: 401 });
  expect(onExpired).toHaveBeenCalledOnce();
  expect(uploads).toHaveLength(1);
});

test('informa el mensaje del servidor y las fallas de conexión', async () => {
  const rejected = await startUpload();
  uploads[0]!.respond(413, { message: 'El PDF supera el máximo de 100 MB' });
  await expect(rejected.result).rejects.toMatchObject({
    status: 413,
    message: 'El PDF supera el máximo de 100 MB',
  });

  const disconnected = await startUpload();
  uploads[1]!.onerror?.();
  await expect(disconnected.result).rejects.toMatchObject({ status: 0 });
});

test('se puede cancelar durante la subida', async () => {
  const { result, controller } = await startUpload();

  controller.abort();

  await expect(result).rejects.toBe(controller.signal.reason);
});

test('no vuelve a subir si se cancela durante la renovación', async () => {
  const { result, controller } = await startUpload();
  onRefresh = () => controller.abort();

  uploads[0]!.respond(401, unauthorized);

  await expect(result).rejects.toMatchObject({ name: 'AbortError' });
  expect(uploads).toHaveLength(1);
});
