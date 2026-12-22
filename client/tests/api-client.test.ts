import type { Session } from '@pdfbook/shared';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApiClient } from '../src/api/client';

const credentials = { email: 'ana@example.com', password: 'una-clave-larga' };

/** Servidor simulado: acepta un solo access token y entrega uno nuevo en cada renovación. */
let validToken: string;
let refreshCount: number;
let refreshStatus: number;
let bookTokens: (string | null)[];

function session(accessToken: string): Session {
  return {
    accessToken,
    user: { id: '2a69c91d-3f44-49ce-827e-92c0a1444b65', name: 'Ana', email: credentials.email },
  };
}

function unauthorized(status = 401) {
  return Response.json({ message: 'Tenés que iniciar sesión' }, { status });
}

async function fakeFetch(url: string, init?: RequestInit) {
  await Promise.resolve();
  if (url === '/api/auth/login') return Response.json(session('inicial'));
  if (url === '/api/auth/logout') return new Response(null, { status: 204 });
  if (url === '/api/auth/refresh') {
    refreshCount += 1;
    if (refreshStatus !== 200) return unauthorized(refreshStatus);
    return Response.json(session(`renovado-${refreshCount}`));
  }
  const token = new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? null;
  bookTokens.push(token);
  return token === validToken ? Response.json([]) : unauthorized();
}

beforeEach(() => {
  validToken = 'inicial';
  refreshCount = 0;
  refreshStatus = 200;
  bookTokens = [];
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function createLoggedInClient() {
  const client = createApiClient();
  const onExpired = vi.fn();
  client.onSessionExpired(onExpired);
  await client.login(credentials);
  return { client, onExpired };
}

test('manda el access token y no renueva si sigue vigente', async () => {
  const { client } = await createLoggedInClient();

  await client.request('/books');

  expect(bookTokens).toEqual(['inicial']);
  expect(refreshCount).toBe(0);
});

test('ante un 401 renueva el token y reintenta', async () => {
  const { client } = await createLoggedInClient();
  validToken = 'renovado-1';

  const response = await client.request('/books');

  expect(response.status).toBe(200);
  expect(bookTokens).toEqual(['inicial', 'renovado-1']);
});

test('reintenta una sola vez', async () => {
  const { client } = await createLoggedInClient();
  validToken = 'ninguno';

  await expect(client.request('/books')).rejects.toMatchObject({ status: 401 });

  expect(bookTokens).toHaveLength(2);
  expect(refreshCount).toBe(1);
});

test('varias peticiones simultáneas comparten la misma renovación', async () => {
  const { client } = await createLoggedInClient();
  validToken = 'renovado-1';

  await Promise.all([client.request('/a'), client.request('/b'), client.request('/c')]);

  expect(refreshCount).toBe(1);
});

test('avisa que la sesión venció si no puede renovarla', async () => {
  const { client, onExpired } = await createLoggedInClient();
  validToken = 'ninguno';
  refreshStatus = 401;

  await expect(client.request('/books')).rejects.toMatchObject({ status: 401 });

  expect(onExpired).toHaveBeenCalledOnce();
  expect(bookTokens).toHaveLength(1);
});

test('un error del servidor al renovar no cierra la sesión', async () => {
  const { client, onExpired } = await createLoggedInClient();
  validToken = 'ninguno';
  refreshStatus = 500;

  await expect(client.request('/books')).rejects.toMatchObject({ status: 500 });

  expect(onExpired).not.toHaveBeenCalled();
});

test('una renovación en curso no reabre la sesión después del logout', async () => {
  const { client } = await createLoggedInClient();

  const refreshing = client.refresh();
  await client.logout();
  await refreshing;

  await client.request('/books').catch(() => null);
  expect(bookTokens[0]).toBeNull();
});
