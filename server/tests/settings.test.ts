import { DEFAULT_SETTINGS, sessionSchema } from '@pdfbook/shared';
import request from 'supertest';
import { afterAll, beforeEach, expect, test } from 'vitest';
import { users, userSettings } from '../src/db/schema';
import { createTestApp } from './test-app';

const { app, db, close } = createTestApp();

let ana: string;

beforeEach(async () => {
  await db.delete(users);
  ana = await createUser('ana@example.com');
});
afterAll(close);

/** Devuelve el header para actuar como el usuario nuevo. */
async function createUser(email: string) {
  const response = await request(app)
    .post('/auth/register')
    .send({ name: 'Ana', email, password: 'una-clave-larga' })
    .expect(201);
  return `Bearer ${sessionSchema.parse(response.body).accessToken}`;
}

async function getSettings(authorization = ana) {
  const response = await request(app)
    .get('/settings')
    .set('Authorization', authorization)
    .expect(200);
  return response.body as unknown;
}

const putSettings = (body: object) =>
  request(app).put('/settings').set('Authorization', ana).send(body);

test('devuelve los valores por defecto si nunca se cambiaron', async () => {
  expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  expect(await db.select().from(userSettings)).toEqual([]);
});

test('guarda los ajustes y los reemplaza la próxima vez', async () => {
  await putSettings({ theme: 'dark', zoom: 'page', lastColor: 'doubt' }).expect(204);
  expect(await getSettings()).toEqual({ theme: 'dark', zoom: 'page', lastColor: 'doubt' });

  await putSettings({ theme: 'sepia', zoom: 'width', lastColor: 'review' }).expect(204);
  expect(await getSettings()).toEqual({ theme: 'sepia', zoom: 'width', lastColor: 'review' });
  expect(await db.select().from(userSettings)).toHaveLength(1);
});

test('cada usuario tiene los suyos', async () => {
  const beto = await createUser('beto@example.com');

  await putSettings({ theme: 'dark', zoom: 'page', lastColor: 'doubt' }).expect(204);

  expect(await getSettings(beto)).toEqual(DEFAULT_SETTINGS);
});

test.each([
  [{ theme: 'rosa', zoom: 'page', lastColor: 'doubt' }, ['theme']],
  [{ theme: 'dark', zoom: 'page', lastColor: 'yellow' }, ['lastColor']],
  [{ theme: 'dark', lastColor: 'doubt' }, ['zoom']],
  [{}, ['theme', 'zoom', 'lastColor']],
])('rechaza %j', async (body, fields) => {
  const response = await putSettings(body).expect(400);

  expect(Object.keys(response.body.fields)).toEqual(fields);
  expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
});

test('exige iniciar sesión', async () => {
  await request(app).get('/settings').expect(401);
  await request(app).put('/settings').send(DEFAULT_SETTINGS).expect(401);
});

test('al borrar un usuario se borran sus ajustes', async () => {
  await putSettings({ theme: 'dark', zoom: 'page', lastColor: 'doubt' }).expect(204);

  await db.delete(users);

  expect(await db.select().from(userSettings)).toEqual([]);
});
