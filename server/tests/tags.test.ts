import {
  bookListSchema,
  bookSchema,
  MAX_TAGS_PER_BOOK,
  sessionSchema,
  TAG_MAX_LENGTH,
  tagSchema,
  type UpdateBookInput,
} from '@pdfbook/shared';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, test } from 'vitest';
import { books, bookTags, tags, users } from '../src/db/schema';
import { createTestApp } from './test-app';

const { app, db, close } = createTestApp();
const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111';

type User = Awaited<ReturnType<typeof createUser>>;
let ana: User;
let beto: User;

beforeEach(async () => {
  await db.delete(users);
  ana = await createUser('ana@example.com');
  beto = await createUser('beto@example.com');
});
afterAll(close);

async function createUser(email: string) {
  const response = await request(app)
    .post('/auth/register')
    .send({ name: 'Ana', email, password: 'una-clave-larga' })
    .expect(201);
  const { accessToken, user } = sessionSchema.parse(response.body);
  return { id: user.id, authorization: `Bearer ${accessToken}` };
}

const postTag = (name: unknown, user = ana) =>
  request(app).post('/tags').set('Authorization', user.authorization).send({ name });
const createTag = async (name: string, user = ana) =>
  tagSchema.parse((await postTag(name, user).expect(201)).body);
const removeTag = (id: string, user = ana) =>
  request(app).delete(`/tags/${id}`).set('Authorization', user.authorization);
const patchBook = (id: string, input: UpdateBookInput, user = ana) =>
  request(app).patch(`/books/${id}`).set('Authorization', user.authorization).send(input);

async function getTagNames(user = ana) {
  const response = await request(app).get('/tags').set('Authorization', user.authorization);
  return (response.body as { name: string }[]).map(({ name }) => name);
}

async function getBooks(user = ana) {
  const response = await request(app).get('/books').set('Authorization', user.authorization);
  return bookListSchema.parse(response.body);
}

async function insertBook(user: User, title = 'Rayuela') {
  const [book] = await db
    .insert(books)
    .values({
      userId: user.id,
      title,
      filePath: 'x.pdf',
      coverPath: 'x.jpg',
      fileSize: 1,
      pageCount: 1,
      fileHash: title,
      hasText: true,
    })
    .returning();
  return book!;
}

describe('etiquetas', () => {
  test('se crean y se listan en orden alfabético, también con acentos', async () => {
    for (const name of ['Zen', 'novela', 'Álgebra', 'Ñandú']) await createTag(name);
    expect(await getTagNames()).toEqual(['Álgebra', 'novela', 'Ñandú', 'Zen']);
  });

  test('una repetida devuelve la que hay, sin distinguir mayúsculas ni espacios', async () => {
    const tag = await createTag('  Álgebra   lineal ');
    expect(tag.name).toBe('Álgebra lineal');
    for (const name of ['Álgebra lineal', 'ÁLGEBRA LINEAL', 'álgebra lineal'.normalize('NFD')]) {
      expect((await postTag(name).expect(200)).body).toEqual(tag);
    }
    // El acento sí distingue.
    await createTag('Algebra lineal');
  });

  test('crear la misma varias veces a la vez guarda una sola', async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () => postTag('Historia')));
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(await db.select().from(tags)).toHaveLength(1);
  });

  test('rechaza las vacías y las demasiado largas', async () => {
    for (const name of ['', '   ', 'a'.repeat(TAG_MAX_LENGTH + 1), undefined, 3]) {
      expect((await postTag(name).expect(400)).body).toHaveProperty('fields.name');
    }
    await createTag('a'.repeat(TAG_MAX_LENGTH));
  });

  test('son de cada usuario', async () => {
    const tag = await createTag('Historia');
    const other = await createTag('historia', beto);
    expect(other.id).not.toBe(tag.id);
    expect(await getTagNames(beto)).toEqual(['historia']);

    const foreign = await removeTag(tag.id, beto).expect(404);
    expect((await removeTag(UNKNOWN_ID, beto).expect(404)).body).toEqual(foreign.body);
    await removeTag('no-es-un-uuid').expect(404);
    expect(await getTagNames()).toEqual(['Historia']);
  });

  test('al borrar una, los libros quedan sin ella', async () => {
    const [novela, historia] = [await createTag('Novela'), await createTag('Historia')];
    const book = await insertBook(ana);
    await patchBook(book.id, { tagIds: [novela.id, historia.id] }).expect(200);

    await removeTag(novela.id).expect(204);

    expect((await getBooks()).map(({ tags }) => tags)).toEqual([[historia]]);
    await removeTag(novela.id).expect(404);
  });

  test('exigen iniciar sesión', async () => {
    await request(app).get('/tags').expect(401);
    await request(app).post('/tags').send({ name: 'Historia' }).expect(401);
    await request(app).delete(`/tags/${UNKNOWN_ID}`).expect(401);
  });
});

describe('etiquetas de un libro', () => {
  test('reemplazan a las que tenía, y no cambian nada más', async () => {
    const [a, b, c] = [await createTag('A'), await createTag('B'), await createTag('C')];
    const book = await insertBook(ana);
    const other = await insertBook(ana, 'Bestiario');
    await patchBook(other.id, { tagIds: [a.id] }).expect(200);

    const first = bookSchema.parse((await patchBook(book.id, { tagIds: [b.id, a.id, b.id] }).expect(200)).body);
    expect(first).toMatchObject({ title: 'Rayuela', tags: [a, b] });
    const second = bookSchema.parse((await patchBook(book.id, { tagIds: [c.id, b.id] }).expect(200)).body);
    expect(second.tags).toEqual([b, c]);

    // Sin `tagIds`, quedan como estaban.
    await patchBook(book.id, { title: 'Otro' }).expect(200);
    const response = await request(app).get(`/books/${book.id}`).set('Authorization', ana.authorization);
    expect(response.body).toMatchObject({ title: 'Otro', tags: [b, c] });

    expect((await patchBook(book.id, { tagIds: [] }).expect(200)).body).toMatchObject({ tags: [] });
    expect((await getBooks()).find(({ id }) => id === other.id)?.tags).toEqual([a]);
  });

  test('tienen que ser del mismo usuario que el libro', async () => {
    const own = await createTag('Novela');
    const foreign = await createTag('Novela', beto);
    const book = await insertBook(ana);
    await patchBook(book.id, { tagIds: [own.id] }).expect(200);

    const response = await patchBook(book.id, { title: 'No', tagIds: [own.id, foreign.id] }).expect(400);
    expect((await patchBook(book.id, { tagIds: [UNKNOWN_ID] }).expect(400)).body).toEqual(response.body);
    // Un libro ajeno, aun con una etiqueta propia.
    await patchBook(book.id, { tagIds: [foreign.id] }, beto).expect(404);

    expect(await getBooks()).toMatchObject([{ title: 'Rayuela', tags: [own] }]);
    expect(await db.select().from(bookTags)).toEqual([{ bookId: book.id, tagId: own.id }]);
  });

  test('rechaza más del máximo y los valores que no son etiquetas', async () => {
    const book = await insertBook(ana);
    const rows = await db
      .insert(tags)
      .values(Array.from({ length: MAX_TAGS_PER_BOOK + 1 }, (_, i) => ({ userId: ana.id, name: `n${i}` })))
      .returning();
    const ids = rows.map(({ id }) => id);

    for (const tagIds of [ids, ['x'], 'x', null]) {
      const response = await patchBook(book.id, { tagIds } as UpdateBookInput).expect(400);
      expect(response.body).toHaveProperty('fields.tagIds');
    }
    await patchBook(book.id, { tagIds: ids.slice(1) }).expect(200);
  });

  test('dos ediciones a la vez no se mezclan', async () => {
    const [a, b] = [await createTag('A'), await createTag('B')];
    const book = await insertBook(ana);
    for (let i = 0; i < 5; i += 1) {
      await Promise.all([
        patchBook(book.id, { tagIds: [a.id] }).expect(200),
        patchBook(book.id, { tagIds: [b.id] }).expect(200),
      ]);
      expect((await getBooks())[0]!.tags).toHaveLength(1);
    }
  });

  test('al borrar el libro, la etiqueta sigue existiendo', async () => {
    const tag = await createTag('Novela');
    const book = await insertBook(ana);
    await patchBook(book.id, { tagIds: [tag.id] }).expect(200);
    await db.delete(books);
    expect(await db.select().from(bookTags)).toEqual([]);
    expect(await getTagNames()).toEqual(['Novela']);
  });
});
