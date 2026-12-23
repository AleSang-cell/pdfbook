import { randomUUID } from 'node:crypto';
import {
  annotationListSchema,
  annotationSchema,
  HIGHLIGHT_MAX_RECTS,
  NOTE_MAX_LENGTH,
  sessionSchema,
} from '@pdfbook/shared';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, test } from 'vitest';
import { annotations, books, users } from '../src/db/schema';
import { createTestApp } from './test-app';

const { app, db, close } = createTestApp();

const RECT = { x: 12.5, y: 30, width: 60.25, height: 2.1 };
const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111';

interface TestUser {
  id: string;
  authorization: string;
}

let ana: TestUser;
let beto: TestUser;
let bookId: string;

beforeEach(async () => {
  await db.delete(users);
  ana = await createUser('ana@example.com');
  beto = await createUser('beto@example.com');
  bookId = await insertBook(ana);
});
afterAll(close);

async function createUser(email: string): Promise<TestUser> {
  const response = await request(app)
    .post('/auth/register')
    .send({ name: 'Ana', email, password: 'una-clave-larga' })
    .expect(201);
  const { accessToken, user } = sessionSchema.parse(response.body);
  return { id: user.id, authorization: `Bearer ${accessToken}` };
}

/** Directo en la base: las anotaciones no usan los archivos. */
async function insertBook(user: TestUser, { hasText = true } = {}) {
  const [book] = await db
    .insert(books)
    .values({
      userId: user.id,
      title: 'Facundo',
      filePath: 'x.pdf',
      coverPath: 'x.jpg',
      fileSize: 1,
      pageCount: 232,
      fileHash: randomUUID(),
      hasText,
    })
    .returning();
  return book!.id;
}

const highlight = (changes: object = {}) => ({
  id: randomUUID(),
  type: 'highlight',
  page: 23,
  color: 'important',
  text: 'El mal que aqueja a la República Argentina es la extensión',
  rects: [RECT],
  ...changes,
});
const pageNote = (changes: object = {}) => ({
  id: randomUUID(),
  type: 'page_note',
  page: 12,
  note: 'Releer la introducción',
  ...changes,
});
const bookmark = (changes: object = {}) => ({
  id: randomUUID(),
  type: 'bookmark',
  page: 19,
  ...changes,
});

const post = (body: object, { user = ana, book = bookId } = {}) =>
  request(app)
    .post(`/books/${book}/annotations`)
    .set('Authorization', user.authorization)
    .send(body);
const patch = (id: string, body: object, user = ana) =>
  request(app).patch(`/annotations/${id}`).set('Authorization', user.authorization).send(body);
const remove = (id: string, user = ana) =>
  request(app).delete(`/annotations/${id}`).set('Authorization', user.authorization);
const get = (query = '', { user = ana, book = bookId } = {}) =>
  request(app).get(`/books/${book}/annotations${query}`).set('Authorization', user.authorization);

async function create(body: object) {
  return annotationSchema.parse((await post(body).expect(201)).body);
}

async function list(query = '') {
  return annotationListSchema.parse((await get(query).expect(200)).body);
}

describe('POST /books/:id/annotations', () => {
  test('guarda los tres tipos, cada uno con sus campos', async () => {
    const bodies = [
      highlight(),
      highlight({ note: '¿Por qué?' }),
      pageNote(),
      bookmark({ color: 'doubt', note: 'no va' }),
    ];
    const responses = [];
    for (const body of bodies) responses.push((await post(body).expect(201)).body);

    const dates = { createdAt: expect.any(String), updatedAt: expect.any(String) };
    expect(responses).toEqual([
      { ...bodies[0], note: null, ...dates },
      { ...bodies[1], ...dates },
      { ...bodies[2], ...dates },
      { id: bodies[3]!.id, type: 'bookmark', page: 19, ...dates },
    ]);
  });

  test('limpia los caracteres de control, y la nota conserva los renglones', async () => {
    const created = await create(
      highlight({ text: ' la\u0000llanura\n', note: ' uno\r\n\tdos\u0000 ' }),
    );

    expect(created).toMatchObject({ text: 'la llanura', note: 'uno\n\tdos' });
  });

  test('una nota vacía en un subrayado equivale a no tener nota', async () => {
    expect(await create(highlight({ note: '  ' }))).toMatchObject({ note: null });
  });

  test('repetir un guardado devuelve la misma anotación', async () => {
    const body = highlight();
    const created = await create(body);

    const response = await post(body).expect(200);

    expect(response.body).toEqual(created);
    expect(await list()).toHaveLength(1);
  });

  test('una anotación borrada se puede volver a crear con el mismo id', async () => {
    const body = highlight();
    await create(body);
    await remove(body.id).expect(204);

    await post(body).expect(201);
  });

  test('hay un solo marcador por página, aunque lleguen varios a la vez', async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () => post(bookmark())));

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(new Set(responses.map(({ body }) => body.id)).size).toBe(1);
    await post(bookmark({ page: 20 })).expect(201);
    expect(await list()).toHaveLength(2);
  });

  test('con el id de una anotación ajena no la devuelve ni la cambia', async () => {
    const body = highlight();
    const created = await create(body);
    const book = await insertBook(beto);

    const response = await post({ ...body, text: 'otro' }, { user: beto, book }).expect(409);

    expect(response.body).toEqual({ message: 'No pudimos guardar la anotación. Probá de nuevo.' });
    expect(await list()).toEqual([created]);
  });

  test('un libro sin texto admite notas y marcadores, pero no subrayados', async () => {
    const book = await insertBook(ana, { hasText: false });

    await post(highlight(), { book }).expect(400);
    await post(pageNote(), { book }).expect(201);
    await post(bookmark(), { book }).expect(201);
  });

  test.each([
    [{ ...highlight(), type: 'otro' }, 'type'],
    [highlight({ id: '1' }), 'id'],
    [highlight({ page: 0 }), 'page'],
    [highlight({ page: 1.5 }), 'page'],
    [highlight({ page: 233 }), 'page'],
    [highlight({ color: 'yellow' }), 'color'],
    [highlight({ text: ' ' }), 'text'],
    [highlight({ rects: [] }), 'rects'],
    [highlight({ rects: [{ ...RECT, x: 101 }] }), 'rects'],
    [highlight({ rects: [{ ...RECT, width: 0 }] }), 'rects'],
    [highlight({ rects: Array(HIGHLIGHT_MAX_RECTS + 1).fill(RECT) }), 'rects'],
    [highlight({ note: 'a'.repeat(NOTE_MAX_LENGTH + 1) }), 'note'],
    [pageNote({ note: ' ' }), 'note'],
    [pageNote({ note: undefined }), 'note'],
    [bookmark({ page: 233 }), 'page'],
  ])('rechaza datos inválidos %#', async (body, field) => {
    const response = await post(body).expect(400);

    expect(Object.keys(response.body.fields)).toEqual([field]);
    expect(await db.select().from(annotations)).toEqual([]);
  });
});

describe('GET /books/:id/annotations', () => {
  test('las devuelve por página, solo las de ese libro', async () => {
    const third = await create(highlight());
    const first = await create(pageNote());
    const second = await create(bookmark());
    await post(bookmark(), { book: await insertBook(ana) }).expect(201);

    expect(await list()).toEqual([first, second, third]);
  });

  test('filtra por tipo y por color', async () => {
    const important = await create(highlight());
    const doubt = await create(highlight({ color: 'doubt' }));
    const note = await create(pageNote());

    expect(await list('?type=highlight')).toEqual([important, doubt]);
    expect(await list('?type=page_note')).toEqual([note]);
    expect(await list('?color=doubt')).toEqual([doubt]);
    expect(await list('?type=page_note&color=doubt')).toEqual([]);
    await get('?type=otro').expect(400);
    await get('?color=yellow').expect(400);
  });
});

describe('PATCH /annotations/:id', () => {
  test('cambia el color y la nota de un subrayado por separado', async () => {
    const created = await create(highlight());

    const colored = await patch(created.id, { color: 'doubt' }).expect(200);
    expect(colored.body).toEqual({
      ...created,
      color: 'doubt',
      updatedAt: expect.any(String),
    });
    expect(Date.parse(colored.body.updatedAt)).toBeGreaterThan(Date.parse(created.updatedAt));

    const noted = await patch(created.id, { note: 'Ver capítulo II' }).expect(200);
    expect(noted.body).toMatchObject({ color: 'doubt', note: 'Ver capítulo II' });

    const cleared = await patch(created.id, { note: '' }).expect(200);
    expect(cleared.body).toMatchObject({ color: 'doubt', note: null });
    expect(await list()).toEqual([cleared.body]);
  });

  test('no cambia la página, el tipo ni el texto subrayado', async () => {
    const created = await create(highlight());

    await patch(created.id, {
      color: 'review',
      page: 1,
      type: 'bookmark',
      text: 'otro',
      bookId: UNKNOWN_ID,
    }).expect(200);

    expect(await list()).toEqual([
      { ...created, color: 'review', updatedAt: expect.any(String) },
    ]);
  });

  test('una nota suelta cambia de texto, pero no puede quedar vacía ni tener color', async () => {
    const { id } = await create(pageNote());

    const response = await patch(id, { note: 'Otra' }).expect(200);
    expect(response.body).toMatchObject({ type: 'page_note', note: 'Otra' });
    await patch(id, { note: ' ' }).expect(400);
    await patch(id, { note: null }).expect(400);
    await patch(id, { color: 'doubt' }).expect(400);
  });

  test('rechaza un color inválido, un cambio vacío y editar un marcador', async () => {
    const { id } = await create(highlight());
    const mark = await create(bookmark());

    await patch(id, { color: 'yellow' }).expect(400);
    await patch(id, {}).expect(400);
    await patch(mark.id, { note: 'hola' }).expect(400);
  });
});

describe('DELETE /annotations/:id', () => {
  test('borra solo esa', async () => {
    const { id } = await create(highlight());
    const other = await create(highlight());

    await remove(id).expect(204);

    expect(await list()).toEqual([other]);
    await remove(id).expect(404);
  });

  test('al borrar el libro se borran sus anotaciones', async () => {
    await create(highlight());

    await db.delete(books);

    expect(await db.select().from(annotations)).toEqual([]);
  });
});

describe('permisos', () => {
  test('un libro o una anotación ajenos responden igual que si no existieran', async () => {
    const created = await create(highlight());
    const asBeto = { user: beto };

    for (const book of [bookId, UNKNOWN_ID, 'no-es-un-id']) {
      const read = await get('', { ...asBeto, book }).expect(404);
      const write = await post(bookmark(), { ...asBeto, book }).expect(404);
      expect(read.body).toEqual({ message: 'No encontramos ese libro' });
      expect(write.body).toEqual(read.body);
    }
    for (const id of [created.id, UNKNOWN_ID, 'no-es-un-id']) {
      const edit = await patch(id, { color: 'doubt' }, beto).expect(404);
      const erase = await remove(id, beto).expect(404);
      expect(edit.body).toEqual({ message: 'No encontramos esa anotación' });
      expect(erase.body).toEqual(edit.body);
    }

    expect(await list()).toEqual([created]);
  });

  test('todos piden sesión', async () => {
    await request(app).get(`/books/${bookId}/annotations`).expect(401);
    await request(app).post(`/books/${bookId}/annotations`).send(bookmark()).expect(401);
    await request(app).patch(`/annotations/${UNKNOWN_ID}`).send({ note: 'a' }).expect(401);
    await request(app).delete(`/annotations/${UNKNOWN_ID}`).expect(401);
  });
});
