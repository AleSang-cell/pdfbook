import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import {
  bookListSchema,
  bookSchema,
  MAX_COVER_SIZE,
  MAX_PDF_SIZE,
  sessionSchema,
  tagSchema,
} from '@pdfbook/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { books, users } from '../src/db/schema';
import { createTestApp } from './test-app';

const { app, db, uploadsDir, close } = createTestApp();

const PDF = Buffer.from('%PDF-1.7\ncontenido de prueba\n%%EOF');
const OTHER_PDF = Buffer.from('%PDF-1.7\notro contenido\n%%EOF');
const COVER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const FIELDS = { title: 'Rayuela', author: 'Julio Cortázar', pageCount: '600', hasText: 'true' };
const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111';

let ana: Awaited<ReturnType<typeof createUser>>;

beforeEach(async () => {
  await db.delete(users);
  for (const name of await readdir(uploadsDir)) {
    if (name !== 'tmp') await rm(join(uploadsDir, name), { recursive: true });
  }
  ana = await createUser('ana@example.com');
});
afterEach(() => {
  vi.restoreAllMocks();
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

interface UploadOptions {
  user?: { authorization: string };
  pdf?: Buffer | null;
  pdfType?: string;
  cover?: Buffer | null;
  fields?: Record<string, string>;
}

function upload({
  user = ana,
  pdf = PDF,
  pdfType = 'application/pdf',
  cover = COVER,
  fields = FIELDS,
}: UploadOptions = {}) {
  const post = request(app).post('/books').set('Authorization', user.authorization).field(fields);
  if (pdf) void post.attach('pdf', pdf, { filename: 'mi libro.pdf', contentType: pdfType });
  if (cover) void post.attach('cover', cover, { filename: 'x.jpg', contentType: 'image/jpeg' });
  return post;
}

async function uploadBook(options?: UploadOptions) {
  return bookSchema.parse((await upload(options).expect(201)).body);
}

/** Todos los archivos guardados, incluidos los temporales. */
async function listFiles() {
  const entries = await readdir(uploadsDir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(uploadsDir.length + 1))
    .sort();
}

async function expectNothingStored() {
  expect(await db.select().from(books)).toEqual([]);
  expect(await listFiles()).toEqual([]);
}

describe('POST /books', () => {
  test('guarda el libro, el PDF y la portada', async () => {
    const book = await uploadBook();

    expect(book).toMatchObject({
      title: 'Rayuela',
      author: 'Julio Cortázar',
      pageCount: 600,
      hasText: true,
      fileSize: PDF.length,
      fileHash: createHash('sha256').update(PDF).digest('hex'),
      progress: null,
    });
    expect(await listFiles()).toEqual([`${ana.id}/${book.id}.jpg`, `${ana.id}/${book.id}.pdf`]);
    expect(await readFile(join(uploadsDir, ana.id, `${book.id}.pdf`))).toEqual(PDF);
    expect(await readFile(join(uploadsDir, ana.id, `${book.id}.jpg`))).toEqual(COVER);

    const [row] = await db.select().from(books);
    expect(row).toMatchObject({
      userId: ana.id,
      filePath: `${ana.id}/${book.id}.pdf`,
      coverPath: `${ana.id}/${book.id}.jpg`,
    });
  });

  test('acepta un libro sin autor ni texto, y limpia los caracteres de control', async () => {
    const book = await uploadBook({
      fields: { title: ' Actas\u00001 ', author: ' ', pageCount: '1', hasText: 'false' },
    });

    expect(book).toMatchObject({ title: 'Actas 1', author: null, hasText: false });
  });

  test('guarda las etiquetas elegidas, y no deja nada si alguna no es del usuario', async () => {
    const createTag = async (user: { authorization: string }, name: string) => {
      const response = await request(app)
        .post('/tags')
        .set('Authorization', user.authorization)
        .send({ name });
      return tagSchema.parse(response.body);
    };
    const own = await createTag(ana, 'Novela');
    const foreign = await createTag(await createUser('beto@example.com'), 'Novela');

    for (const tagIds of [JSON.stringify([own.id, foreign.id]), JSON.stringify([UNKNOWN_ID]), '{', '["x"]']) {
      const response = await upload({ fields: { ...FIELDS, tagIds } }).expect(400);
      expect(response.body).toHaveProperty('fields.tagIds');
    }
    expect(await db.select().from(books)).toEqual([]);
    expect(await listFiles()).toEqual([]);

    const book = await uploadBook({ fields: { ...FIELDS, tagIds: JSON.stringify([own.id]) } });
    expect(book.tags).toEqual([own]);
  });

  test('responde 409 si el archivo ya está en la biblioteca', async () => {
    const book = await uploadBook();

    const response = await upload({ fields: { ...FIELDS, title: 'Otro título' } });

    expect(response.status).toBe(409);
    expect(response.body.message).toBe('Ese libro ya está en tu biblioteca');
    expect(await db.select().from(books)).toHaveLength(1);
    expect(await listFiles()).toEqual([`${ana.id}/${book.id}.jpg`, `${ana.id}/${book.id}.pdf`]);
  });

  test('guarda uno solo si el mismo archivo se sube varias veces a la vez', async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () => upload()));

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(await db.select().from(books)).toHaveLength(1);
    expect(await listFiles()).toHaveLength(2);
  });

  test('dos usuarios pueden tener el mismo archivo', async () => {
    const beto = await createUser('beto@example.com');

    await uploadBook();
    await uploadBook({ user: beto });

    expect(await listFiles()).toHaveLength(4);
  });

  test.each<[string, UploadOptions, string]>([
    ['un archivo que no es PDF', { pdf: Buffer.from('hola') }, 'PDF válido'],
    ['un PDF vacío', { pdf: Buffer.alloc(0) }, 'PDF válido'],
    ['un archivo que no se declara como PDF', { pdfType: 'text/plain' }, 'PDF válido'],
    ['una portada que no es JPEG', { cover: Buffer.from('<svg></svg>') }, 'JPEG válida'],
    ['una portada cortada', { cover: COVER.subarray(0, 5) }, 'JPEG válida'],
    ['una subida sin PDF', { pdf: null }, 'Falta el PDF'],
    ['una subida sin portada', { cover: null }, 'Falta la portada'],
  ])('rechaza %s', async (_name, options, message) => {
    const response = await upload(options);

    expect(response.status).toBe(400);
    expect(response.body.message).toContain(message);
    await expectNothingStored();
  });

  test('indica qué campos no son válidos', async () => {
    const response = await upload({ fields: { title: ' ', pageCount: '0', hasText: 'quizás' } });

    expect(response.status).toBe(400);
    expect(Object.keys(response.body.fields).sort()).toEqual(['hasText', 'pageCount', 'title']);
    await expectNothingStored();
  });

  test('acepta un PDF del tamaño máximo y responde 413 si lo supera', async () => {
    const pdf = Buffer.alloc(MAX_PDF_SIZE + 1);
    PDF.copy(pdf);

    const response = await upload({ pdf });
    expect(response.status).toBe(413);
    expect(response.body.message).toBe('El PDF supera el máximo de 100 MB');
    await expectNothingStored();

    await upload({ pdf: pdf.subarray(0, MAX_PDF_SIZE) }).expect(201);
  }, 30_000);

  test('responde 413 si la portada supera su propio máximo', async () => {
    const cover = Buffer.alloc(MAX_COVER_SIZE + 1);
    COVER.copy(cover);

    const response = await upload({ cover });

    expect(response.status).toBe(413);
    expect(response.body.message).toBe('La portada supera el máximo de 2 MB');
    await expectNothingStored();
  });

  test('responde 400 ante una subida mal formada', async () => {
    const post = (type: string, body: string) =>
      request(app)
        .post('/books')
        .set('Authorization', ana.authorization)
        .set('Content-Type', type)
        .send(body);

    await post('multipart/form-data', 'x').expect(400);
    await post('multipart/form-data; boundary=x', '--x\r\nmal').expect(400);
    await post('application/json', '{}').expect(400);
    await upload().attach('otro', PDF, 'otro.pdf').expect(400);
    await expectNothingStored();
  });

  test('no deja nada si no se pueden guardar los archivos', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Un archivo en el lugar de la carpeta del usuario hace fallar el guardado.
    await writeFile(join(uploadsDir, ana.id), '');

    await upload().expect(500);

    expect(await db.select().from(books)).toEqual([]);
    expect(await listFiles()).toEqual([ana.id]);
  });

  test('no deja archivos si falla la base', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.delete(users);

    await upload().expect(500);

    await expectNothingStored();
  });

  test('no deja nada si se corta la conexión durante la subida', async () => {
    const server = app.listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const post = httpRequest({
        port: (server.address() as AddressInfo).port,
        host: '127.0.0.1',
        path: '/books',
        method: 'POST',
        headers: {
          Authorization: ana.authorization,
          'Content-Type': 'multipart/form-data; boundary=x',
        },
      });
      post.on('error', () => {});
      post.write(
        '--x\r\nContent-Disposition: form-data; name="pdf"; filename="a.pdf"\r\n' +
          'Content-Type: application/pdf\r\n\r\n%PDF-1.7\n',
      );
      post.write(Buffer.alloc(256 * 1024));
      await vi.waitFor(async () => expect(await listFiles()).toHaveLength(1));

      post.destroy();

      await vi.waitFor(expectNothingStored);
    } finally {
      server.close();
    }
  });
});

test('recibe toda la subida antes de responder un 401, para que el navegador vea la respuesta', async () => {
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const chunk = Buffer.alloc(1024 * 1024);
    const post = httpRequest({
      port: (server.address() as AddressInfo).port,
      host: '127.0.0.1',
      path: '/books',
      method: 'POST',
      headers: {
        Authorization: 'Bearer vencido',
        'Content-Type': 'multipart/form-data; boundary=x',
        'Content-Length': chunk.length * 2,
      },
    });
    const onResponse = vi.fn();
    post.on('response', onResponse);

    post.write(chunk);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(onResponse).not.toHaveBeenCalled();

    post.end(chunk);
    await vi.waitFor(() => expect(onResponse).toHaveBeenCalledOnce());
    expect(onResponse.mock.calls[0]![0].statusCode).toBe(401);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

describe('GET /books', () => {
  test('devuelve los libros del usuario, los más nuevos primero', async () => {
    const beto = await createUser('beto@example.com');
    const first = await uploadBook();
    const second = await uploadBook({ pdf: OTHER_PDF });
    await uploadBook({ user: beto });

    const response = await request(app)
      .get('/books')
      .set('Authorization', ana.authorization)
      .expect(200);

    expect(bookListSchema.parse(response.body)).toEqual([second, first]);
    // Las rutas y el dueño son internos.
    expect(Object.keys(response.body[0])).not.toContain('filePath');
    expect(Object.keys(response.body[0])).not.toContain('userId');
  });
});

describe('GET /books/:id', () => {
  test('devuelve el libro', async () => {
    const book = await uploadBook();

    const response = await request(app)
      .get(`/books/${book.id}`)
      .set('Authorization', ana.authorization)
      .expect(200);

    expect(response.body).toEqual(book);
  });
});

describe('GET /books/:id/cover', () => {
  test('devuelve la portada', async () => {
    const book = await uploadBook();

    const response = await request(app)
      .get(`/books/${book.id}/cover`)
      .set('Authorization', ana.authorization)
      .expect(200);

    expect(response.get('Content-Type')).toBe('image/jpeg');
    expect(response.get('Cache-Control')).toBe('private, no-cache');
    expect(response.body).toEqual(COVER);
  });
});

describe('GET /books/:id/file', () => {
  const getFile = (id: string, range?: string) => {
    const get = request(app).get(`/books/${id}/file`).set('Authorization', ana.authorization);
    return range ? get.set('Range', range) : get;
  };

  test('devuelve el PDF entero y avisa que acepta rangos', async () => {
    const book = await uploadBook();

    const response = await getFile(book.id).expect(200);

    expect(response.get('Content-Type')).toBe('application/pdf');
    expect(response.get('Accept-Ranges')).toBe('bytes');
    expect(response.get('Cache-Control')).toBe('private, no-cache');
    expect(response.body).toEqual(PDF);
  });

  test.each([
    ['del principio', 'bytes=0-7', 0, 8],
    ['del medio', 'bytes=5-9', 5, 10],
    ['hasta el final', 'bytes=10-', 10, PDF.length],
    ['que se pasa del final', 'bytes=10-99999', 10, PDF.length],
  ])('devuelve solo el rango pedido: %s', async (_name, range, start, end) => {
    const book = await uploadBook();

    const response = await getFile(book.id, range).expect(206);

    expect(response.get('Content-Range')).toBe(`bytes ${start}-${end - 1}/${PDF.length}`);
    expect(response.body).toEqual(PDF.subarray(start, end));
  });

  test('responde 416 si el rango está fuera del archivo', async () => {
    const book = await uploadBook();

    const response = await getFile(book.id, `bytes=${PDF.length}-`).expect(416);

    expect(response.get('Content-Type')).toMatch('application/json');
    expect(response.body).toEqual({ message: 'La petición no es válida' });
  });
});

describe('PUT /books/:id/progress', () => {
  const putProgress = (id: string, body: object) =>
    request(app).put(`/books/${id}/progress`).set('Authorization', ana.authorization).send(body);

  async function getProgress(id: string) {
    const response = await request(app)
      .get(`/books/${id}`)
      .set('Authorization', ana.authorization)
      .expect(200);
    return bookSchema.parse(response.body).progress;
  }

  test('guarda la posición y la fecha, y las reemplaza la próxima vez', async () => {
    const book = await uploadBook();
    const before = Date.now();

    await putProgress(book.id, { lastPage: 23, lastPosition: 0.123456789 }).expect(204);

    const progress = await getProgress(book.id);
    expect(progress).toMatchObject({ lastPage: 23, lastPosition: 0.123456789 });
    expect(Date.parse(progress!.lastReadAt)).toBeGreaterThanOrEqual(before);

    await putProgress(book.id, { lastPage: 600, lastPosition: -0.4 }).expect(204);
    expect(await getProgress(book.id)).toMatchObject({ lastPage: 600, lastPosition: -0.4 });
  });

  test('no cambia los otros libros', async () => {
    const book = await uploadBook();
    const other = await uploadBook({ pdf: OTHER_PDF });

    await putProgress(book.id, { lastPage: 2, lastPosition: 0 }).expect(204);

    expect(await getProgress(other.id)).toBeNull();
  });

  test.each([
    ['página 0', { lastPage: 0, lastPosition: 0 }, 'lastPage'],
    ['página con decimales', { lastPage: 1.5, lastPosition: 0 }, 'lastPage'],
    ['página que el libro no tiene', { lastPage: 601, lastPosition: 0 }, 'lastPage'],
    ['posición fuera de rango', { lastPage: 1, lastPosition: 1.1 }, 'lastPosition'],
    ['posición faltante', { lastPage: 1 }, 'lastPosition'],
  ])('rechaza una %s', async (_name, body, field) => {
    const book = await uploadBook();

    const response = await putProgress(book.id, body).expect(400);

    expect(Object.keys(response.body.fields)).toEqual([field]);
    expect(await getProgress(book.id)).toBeNull();
  });
});

describe('PATCH /books/:id', () => {
  const patch = (id: string, body: object) =>
    request(app).patch(`/books/${id}`).set('Authorization', ana.authorization).send(body);

  test('corrige solo los campos enviados', async () => {
    const book = await uploadBook();

    const response = await patch(book.id, { title: ' Bestiario ' }).expect(200);
    expect(response.body).toEqual({ ...book, title: 'Bestiario' });

    await patch(book.id, { author: '' }).expect(200);
    const [row] = await db.select().from(books);
    expect(row).toMatchObject({ title: 'Bestiario', author: null });
  });

  test('ignora los campos que no se pueden editar', async () => {
    const book = await uploadBook();

    const response = await patch(book.id, { title: 'Nuevo', fileHash: 'x', userId: UNKNOWN_ID });

    expect(response.body).toEqual({ ...book, title: 'Nuevo' });
  });

  test('rechaza un título vacío y una edición sin cambios', async () => {
    const book = await uploadBook();

    const response = await patch(book.id, { title: ' ' }).expect(400);
    expect(response.body.fields.title).toEqual(['Ingresá el título']);
    await patch(book.id, {}).expect(400);
  });
});

describe('DELETE /books/:id', () => {
  const remove = (id: string) =>
    request(app).delete(`/books/${id}`).set('Authorization', ana.authorization);

  test('borra la fila y los archivos, y permite volver a subirlo', async () => {
    const book = await uploadBook();
    const other = await uploadBook({ pdf: OTHER_PDF });

    await remove(book.id).expect(204);

    expect(await db.select().from(books)).toHaveLength(1);
    expect(await listFiles()).toEqual([`${ana.id}/${other.id}.jpg`, `${ana.id}/${other.id}.pdf`]);
    await remove(book.id).expect(404);
    await uploadBook();
  });

  test('funciona aunque los archivos ya no estén', async () => {
    const book = await uploadBook();
    await rm(join(uploadsDir, ana.id), { recursive: true });

    await remove(book.id).expect(204);

    await expectNothingStored();
  });
});

describe('acceso', () => {
  const endpoints: ['get' | 'patch' | 'put' | 'delete', string][] = [
    ['get', ''],
    ['patch', ''],
    ['delete', ''],
    ['get', '/cover'],
    ['get', '/file'],
    ['put', '/progress'],
  ];

  test.each(endpoints)('%s /books/:id%s responde 404 si no es del usuario', async (method, path) => {
    const book = await uploadBook();
    const beto = await createUser('beto@example.com');
    const send = (id: string) =>
      request(app)[method](`/books/${id}${path}`)
        .set('Authorization', beto.authorization)
        .send(method === 'patch' ? { title: 'Ajeno' } : undefined);

    const foreign = await send(book.id).expect(404);
    const unknown = await send(UNKNOWN_ID).expect(404);
    const invalid = await send('no-es-un-uuid').expect(404);

    expect(foreign.body).toEqual(unknown.body);
    expect(invalid.body).toEqual(unknown.body);
    // El libro de Ana sigue intacto.
    expect((await db.select().from(books))[0]!.title).toBe(book.title);
    expect(await listFiles()).toHaveLength(2);
  });

  test('todos los endpoints exigen iniciar sesión', async () => {
    const path = `/books/${UNKNOWN_ID}`;
    await request(app).get('/books').expect(401);
    await request(app).post('/books').expect(401);
    for (const [method, suffix] of endpoints) {
      await request(app)[method](`${path}${suffix}`).expect(401);
    }
  });
});
