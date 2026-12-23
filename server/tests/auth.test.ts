import { sessionSchema } from '@pdfbook/shared';
import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, test } from 'vitest';
import { REFRESH_TOKEN_DURATION_MS } from '../src/auth/refresh-token';
import { refreshTokens, users } from '../src/db/schema';
import { createTestApp, TEST_JWT_SECRET } from './test-app';

const { app, db, close } = createTestApp();

const ana = { name: 'Ana', email: 'ana@example.com', password: 'una-clave-larga' };

beforeEach(async () => {
  await db.delete(users);
});
afterAll(close);

/** Registra a Ana con un agente que conserva la cookie, como un navegador. */
async function registerAna() {
  const agent = request.agent(app);
  const response = await agent.post('/auth/register').send(ana).expect(201);
  return { agent, response, session: sessionSchema.parse(response.body) };
}

function signToken(userId: string, expiresAt: string, secret = TEST_JWT_SECRET) {
  return new SignJWT()
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setExpirationTime(expiresAt)
    .sign(new TextEncoder().encode(secret));
}

describe('POST /auth/register', () => {
  test('crea la cuenta y deja la sesión iniciada', async () => {
    const { agent, response, session } = await registerAna();

    expect(session.user).toMatchObject({ name: ana.name, email: ana.email });
    expect(JSON.stringify(response.body)).not.toContain('argon2');

    const cookie = response.get('Set-Cookie')?.[0];
    expect(cookie).toMatch(/^refresh_token=/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Max-Age=2592000');

    await agent.post('/auth/refresh').expect(200);
  });

  test('guarda solo los hashes de la contraseña y del refresh token', async () => {
    const { response } = await registerAna();
    const refreshToken = /^refresh_token=([^;]+)/.exec(response.get('Set-Cookie')![0]!)![1]!;

    const [user] = await db.select().from(users);
    const [storedToken] = await db.select().from(refreshTokens);

    expect(user!.passwordHash).toMatch(/^\$argon2id\$/);
    expect(storedToken!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(storedToken!.tokenHash).not.toBe(refreshToken);
  });

  test('rechaza un email repetido, aunque cambien las mayúsculas', async () => {
    await registerAna();

    const response = await request(app)
      .post('/auth/register')
      .send({ ...ana, email: 'ANA@Example.com' });

    expect(response.status).toBe(409);
    expect(response.get('Set-Cookie')).toBeUndefined();
    expect(await db.select().from(users)).toHaveLength(1);
  });

  test('indica qué campos no son válidos', async () => {
    const response = await request(app)
      .post('/auth/register')
      .send({ name: ' ', email: 'ana', password: 'corta' });

    expect(response.status).toBe(400);
    expect(Object.keys(response.body.fields).sort()).toEqual(['email', 'name', 'password']);
  });

  test('responde 400 ante un JSON mal formado', async () => {
    await request(app)
      .post('/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);
  });
});

describe('POST /auth/login', () => {
  test('inicia sesión sin distinguir mayúsculas en el email', async () => {
    await registerAna();

    const agent = request.agent(app);
    const response = await agent
      .post('/auth/login')
      .send({ email: 'ANA@example.com', password: ana.password });

    expect(response.status).toBe(200);
    expect(sessionSchema.parse(response.body).user.email).toBe(ana.email);
    await agent.post('/auth/refresh').expect(200);
  });

  test('responde el mismo error si falla el email o la contraseña', async () => {
    await registerAna();

    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ email: ana.email, password: 'otra-clave-larga' });
    const wrongEmail = await request(app)
      .post('/auth/login')
      .send({ email: 'otra@example.com', password: ana.password });

    expect(wrongPassword.status).toBe(401);
    expect(wrongEmail.status).toBe(401);
    expect(wrongEmail.body).toEqual(wrongPassword.body);
    expect(wrongPassword.get('Set-Cookie')).toBeUndefined();
  });
});

describe('GET /auth/me', () => {
  test('devuelve el usuario del token', async () => {
    const { session } = await registerAna();

    const response = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(session.user);
  });

  test('rechaza la petición sin token', async () => {
    await request(app).get('/auth/me').expect(401);
  });

  test('rechaza un token vencido o firmado con otro secreto', async () => {
    const { session } = await registerAna();
    const expired = await signToken(session.user.id, '-1s');
    const forged = await signToken(session.user.id, '15m', 'otro-secreto-que-no-es-el-del-servidor');

    for (const token of [expired, forged]) {
      await request(app).get('/auth/me').set('Authorization', `Bearer ${token}`).expect(401);
    }
  });
});

describe('POST /auth/refresh', () => {
  test('entrega un access token que funciona', async () => {
    const { agent } = await registerAna();

    const response = await agent.post('/auth/refresh').expect(200);
    const { accessToken, user } = sessionSchema.parse(response.body);

    expect(user.email).toBe(ana.email);
    await request(app).get('/auth/me').set('Authorization', `Bearer ${accessToken}`).expect(200);
  });

  test('vuelve a contar los 30 días en la base y en la cookie, sin rotar el token', async () => {
    const { agent, response } = await registerAna();
    const cookie = response.get('Set-Cookie')![0]!.split(';')[0]!;
    const [original] = await db.select().from(refreshTokens);
    await db.update(refreshTokens).set({ expiresAt: new Date(Date.now() + 60_000) });

    const before = Date.now();
    const refresh = await agent.post('/auth/refresh').expect(200);
    const after = Date.now();

    const renewedCookie = refresh.get('Set-Cookie')![0]!;
    expect(renewedCookie.split(';')[0]).toBe(cookie);
    expect(renewedCookie).toContain('Max-Age=2592000');
    expect(renewedCookie).toContain('HttpOnly');
    expect(renewedCookie).toContain('SameSite=Strict');

    const [renewed] = await db.select().from(refreshTokens);
    expect(renewed!.tokenHash).toBe(original!.tokenHash);
    expect(renewed!.expiresAt.getTime()).toBeGreaterThanOrEqual(before + REFRESH_TOKEN_DURATION_MS);
    expect(renewed!.expiresAt.getTime()).toBeLessThanOrEqual(after + REFRESH_TOKEN_DURATION_MS);
  });

  test('no renueva las otras sesiones', async () => {
    const { agent } = await registerAna();
    await request(app).post('/auth/login').send(ana).expect(200);
    const soon = new Date(Date.now() + 60_000);
    await db.update(refreshTokens).set({ expiresAt: soon });
    await agent.post('/auth/refresh').expect(200);

    const tokens = await db.select().from(refreshTokens);
    expect(tokens.filter(({ expiresAt }) => expiresAt.getTime() === soon.getTime())).toHaveLength(1);
  });

  test('rechaza la petición sin cookie', async () => {
    await request(app).post('/auth/refresh').expect(401);
  });

  test('rechaza un refresh token vencido', async () => {
    const { agent } = await registerAna();
    await db.update(refreshTokens).set({ expiresAt: new Date(Date.now() - 1000) });

    const response = await agent.post('/auth/refresh').expect(401);
    expect(response.get('Set-Cookie')).toBeUndefined();
  });
});

describe('POST /auth/logout', () => {
  test('invalida el refresh token en la base y borra la cookie', async () => {
    const { agent, response } = await registerAna();
    const cookie = response.get('Set-Cookie')![0]!.split(';')[0]!;

    const logout = await agent.post('/auth/logout').expect(204);

    expect(logout.get('Set-Cookie')?.[0]).toMatch(/^refresh_token=;.*Expires=Thu, 01 Jan 1970/);
    expect(await db.select().from(refreshTokens)).toEqual([]);
    // Aunque alguien conserve la cookie anterior, ya no sirve.
    await request(app).post('/auth/refresh').set('Cookie', cookie).expect(401);
  });

  test('no cierra las otras sesiones del usuario', async () => {
    const { agent } = await registerAna();
    const otherAgent = request.agent(app);
    await otherAgent.post('/auth/login').send(ana).expect(200);

    await agent.post('/auth/logout').expect(204);

    await otherAgent.post('/auth/refresh').expect(200);
  });

  test('responde bien aunque no haya sesión', async () => {
    await request(app).post('/auth/logout').expect(204);
  });
});
