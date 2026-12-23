import type { Annotation, CreateAnnotationInput, HighlightColor, UpdateHighlightInput } from '@pdfbook/shared';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createAnnotationStore } from '../src/annotations/annotation-store';
import { ApiRequestError } from '../src/api/client';

const DATE = '2026-12-23T12:00:00.000Z';
const mark = (page: number, id = `id-${page}`) => ({ id, type: 'bookmark' as const, page });
const stored = (page: number, id?: string): Annotation => ({
  ...mark(page, id),
  createdAt: DATE,
  updatedAt: DATE,
});
const highlight = (id: string, color: HighlightColor = 'important') => ({
  id,
  type: 'highlight' as const,
  page: 1,
  color,
  text: 'texto',
  rects: [{ x: 10, y: 10, width: 20, height: 2 }],
  note: null,
});
const storedHighlight = (id: string, color?: HighlightColor): Annotation => ({
  ...highlight(id, color),
  createdAt: DATE,
  updatedAt: DATE,
});
const offline = () => new ApiRequestError(0, 'Sin conexión');

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function createStore(initial: Annotation[] = []) {
  const api = {
    load: vi.fn(async () => initial),
    create: vi.fn(
      async (input: CreateAnnotationInput) =>
        ({ ...input, createdAt: DATE, updatedAt: DATE }) as Annotation,
    ),
    update: vi.fn(
      async (id: string, { color, note }: UpdateHighlightInput) =>
        ({ ...storedHighlight(id, color), note: note ?? null }) as Annotation,
    ),
    remove: vi.fn<(id: string) => Promise<void>>(async () => {}),
  };
  const onPendingChange = vi.fn<(hasPending: boolean) => void>();
  const store = createAnnotationStore(api, onPendingChange);
  const getPages = () => store.getSnapshot().annotations.map(({ page }) => page);
  const getColors = () =>
    store
      .getSnapshot()
      .annotations.map((annotation) => annotation.type === 'highlight' && annotation.color);
  const getNotes = () =>
    store
      .getSnapshot()
      .annotations.map((annotation) => annotation.type === 'highlight' && annotation.note);
  const settle = () => vi.advanceTimersByTimeAsync(0);
  return { api, store, onPendingChange, getPages, getColors, getNotes, settle };
}

test('muestra el cambio antes de guardarlo, y avisa mientras está pendiente', async () => {
  const { api, store, onPendingChange, getPages, settle } = createStore();

  store.create(mark(5));
  expect(getPages()).toEqual([5]);
  expect(onPendingChange.mock.calls).toEqual([[true]]);

  await settle();
  expect(api.create).toHaveBeenCalledExactlyOnceWith(mark(5));
  expect(store.getSnapshot().annotations).toEqual([stored(5)]);
  expect(onPendingChange.mock.calls).toEqual([[true], [false]]);
});

test('guarda de a uno y en orden', async () => {
  const { api, store, getPages, settle } = createStore();
  const log: string[] = [];
  api.create.mockImplementation(async ({ id, page }) => {
    log.push(`empieza ${id}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
    log.push(`termina ${id}`);
    return stored(page, id);
  });
  api.remove.mockImplementation(async (id) => void log.push(`borra ${id}`));

  store.create(mark(1));
  store.remove('id-1');
  store.create(mark(2));
  expect(getPages()).toEqual([2]);
  // El primero ya se está mandando, pero los otros se perderían.
  expect(store.isAtRisk()).toBe(true);
  await vi.advanceTimersByTimeAsync(100);
  await settle();

  expect(log).toEqual([
    'empieza id-1',
    'termina id-1',
    'borra id-1',
    'empieza id-2',
    'termina id-2',
  ]);
  expect(getPages()).toEqual([2]);
  expect(store.isAtRisk()).toBe(false);
});

test('sin conexión conserva los cambios, y al reintentar los guarda y quita el error', async () => {
  const { api, store, getPages, settle } = createStore();
  await store.load();
  api.create.mockRejectedValueOnce(offline());

  store.create(mark(1));
  await settle();
  store.create(mark(2));
  await settle();
  expect(getPages()).toEqual([1, 2]);
  expect(store.getSnapshot().error).toEqual({
    message: 'No guardamos el cambio. Sin conexión',
    canRetry: true,
  });
  expect(store.isAtRisk()).toBe(true);
  expect(api.create).toHaveBeenCalledOnce();

  await vi.advanceTimersByTimeAsync(10_000);
  expect(api.create.mock.calls.map(([{ page }]) => page)).toEqual([1, 1, 2]);
  expect(store.getSnapshot().error).toBeNull();
  expect(store.isAtRisk()).toBe(false);
});

test('se puede reintentar sin esperar', async () => {
  const { api, store, settle } = createStore();
  api.create.mockRejectedValueOnce(offline());
  store.create(mark(1));
  await settle();

  store.retry();
  expect(store.getSnapshot().error).toBeNull();
  await settle();
  expect(api.create).toHaveBeenCalledTimes(2);

  await vi.advanceTimersByTimeAsync(20_000);
  expect(api.create).toHaveBeenCalledTimes(2);
});

test('si el servidor rechaza un cambio, lo deshace y sigue con los demás', async () => {
  const { api, store, getPages, settle } = createStore();
  await store.load();
  api.create.mockRejectedValueOnce(new ApiRequestError(400, 'El libro no tiene esa página'));

  store.create(mark(999));
  store.create(mark(2));
  await settle();

  expect(getPages()).toEqual([2]);
  expect(store.getSnapshot().error).toEqual({
    message: 'No guardamos el cambio. El libro no tiene esa página',
    canRetry: false,
  });
  expect(store.isAtRisk()).toBe(false);
});

test('si vence la sesión, conserva el cambio', async () => {
  const { api, store, getPages, settle } = createStore();
  api.create.mockRejectedValueOnce(new ApiRequestError(401, 'Tenés que iniciar sesión'));

  store.create(mark(1));
  await settle();

  expect(getPages()).toEqual([1]);
  expect(store.getSnapshot().error?.canRetry).toBe(true);
});

test('si la página ya tenía un marcador, borra el que está guardado', async () => {
  const { api, store, getPages, settle } = createStore();
  api.create.mockResolvedValueOnce(stored(5, 'de-otra-pestaña'));

  store.create(mark(5));
  store.remove('id-5');
  await settle();

  expect(api.remove).toHaveBeenCalledExactlyOnceWith('de-otra-pestaña');
  expect(getPages()).toEqual([]);
});

test('una carga no pisa lo que se guardó mientras tanto', async () => {
  const { api, store, getPages, settle } = createStore();
  let respond!: (annotations: Annotation[]) => void;
  api.load.mockReturnValueOnce(new Promise((resolve) => (respond = resolve)));

  const loading = store.load();
  store.create(mark(3));
  store.remove('id-1');
  await settle();
  respond([stored(1), stored(2)]);
  await loading;

  expect(getPages()).toEqual([2, 3]);
});

test('si falla la carga, se puede reintentar', async () => {
  const { api, store, getPages, settle } = createStore([stored(4)]);
  api.load.mockRejectedValueOnce(offline());

  await store.load();
  expect(store.getSnapshot()).toMatchObject({
    isLoaded: false,
    error: { message: 'No pudimos cargar tus anotaciones. Sin conexión', canRetry: true },
  });

  store.retry();
  await settle();
  expect(getPages()).toEqual([4]);
  expect(store.getSnapshot()).toMatchObject({ isLoaded: true, error: null });
});

test('si falla una recarga, conserva lo que había y se puede reintentar', async () => {
  const { api, store, getPages, settle } = createStore([stored(4)]);
  await store.load();
  api.load.mockRejectedValueOnce(offline());

  await store.load();
  expect(getPages()).toEqual([4]);

  store.retry();
  await settle();
  expect(api.load).toHaveBeenCalledTimes(3);
  expect(store.getSnapshot().error).toBeNull();
});

test('cambia el color al instante, sin mover el subrayado de lugar', async () => {
  const { api, store, getColors, settle } = createStore([
    storedHighlight('a'),
    storedHighlight('b'),
  ]);
  await store.load();

  store.update('a', { color: 'doubt' });
  expect(getColors()).toEqual(['doubt', 'important']);

  await settle();
  expect(api.update).toHaveBeenCalledExactlyOnceWith('a', { color: 'doubt' });
  expect(getColors()).toEqual(['doubt', 'important']);
});

test('si el servidor rechaza el color nuevo, vuelve al anterior', async () => {
  const { api, store, getColors, settle } = createStore([storedHighlight('a')]);
  await store.load();
  api.update.mockRejectedValueOnce(new ApiRequestError(404, 'No encontramos esa anotación'));

  store.update('a', { color: 'doubt' });
  await settle();

  expect(getColors()).toEqual(['important']);
  expect(store.getSnapshot().error?.canRetry).toBe(false);
});

test('sin conexión, borrar y deshacer deja el subrayado como estaba', async () => {
  const { api, store, getColors, settle } = createStore([storedHighlight('a', 'review')]);
  await store.load();
  api.remove.mockRejectedValueOnce(offline());

  store.remove('a');
  await settle();
  expect(getColors()).toEqual([]);
  store.create(highlight('a', 'review'));
  expect(getColors()).toEqual(['review']);

  await vi.advanceTimersByTimeAsync(10_000);
  expect(api.remove).toHaveBeenCalledTimes(2);
  expect(api.create).toHaveBeenCalledExactlyOnceWith(highlight('a', 'review'));
  expect(getColors()).toEqual(['review']);
});

const rejection = (status = 400) => new ApiRequestError(status, 'No se puede');

test('si el servidor rechaza una nota, la conserva sin frenar los demás cambios', async () => {
  const { api, store, onPendingChange, getNotes, settle } = createStore([storedHighlight('a')]);
  await store.load();
  api.update.mockRejectedValueOnce(rejection());

  store.update('a', { note: 'Ver capítulo II' });
  store.create(mark(2));
  await settle();

  expect(getNotes()).toEqual(['Ver capítulo II', false]);
  expect(api.create).toHaveBeenCalledOnce();
  expect(store.getSnapshot().error).toEqual({
    message: 'No guardamos la nota. No se puede',
    canRetry: true,
  });
  expect(store.isAtRisk()).toBe(true);
  expect(onPendingChange.mock.calls).toEqual([[true]]);

  store.retry();
  await settle();
  expect(api.update).toHaveBeenCalledTimes(2);
  expect(store.getSnapshot().error).toBeNull();
  expect(store.isAtRisk()).toBe(false);
  expect(onPendingChange.mock.calls).toEqual([[true], [false]]);
});

test('si rechaza el subrayado, conserva también la nota que venía después', async () => {
  const { api, store, getNotes, settle } = createStore();
  await store.load();
  api.create.mockRejectedValueOnce(rejection());

  store.create(highlight('a'));
  store.update('a', { note: 'Importa' });
  await settle();
  expect(getNotes()).toEqual(['Importa']);
  expect(api.update).not.toHaveBeenCalled();

  // Un cambio nuevo manda primero lo que estaba apartado.
  store.update('a', { note: 'Importa mucho' });
  await settle();
  expect(api.create).toHaveBeenCalledTimes(2);
  expect(api.update.mock.calls.map(([, { note }]) => note)).toEqual(['Importa', 'Importa mucho']);
  expect(store.getSnapshot().error).toBeNull();
});

test('si el subrayado se borró en otra pestaña, lo vuelve a crear con la nota', async () => {
  const { api, store, getNotes, settle } = createStore([storedHighlight('a', 'doubt')]);
  await store.load();
  api.update.mockRejectedValueOnce(rejection(404));

  store.update('a', { note: 'Ver' });
  await settle();

  expect(api.create).toHaveBeenCalledExactlyOnceWith({ ...highlight('a', 'doubt'), note: 'Ver' });
  expect(getNotes()).toEqual(['Ver']);
  expect(store.getSnapshot().error).toBeNull();
});

test('borrar un subrayado con una nota rechazada quita el aviso', async () => {
  const { api, store, getNotes, settle } = createStore([storedHighlight('a')]);
  await store.load();
  api.update.mockRejectedValueOnce(rejection());
  store.update('a', { note: 'Ver' });
  await settle();

  store.remove('a');
  await settle();

  expect(getNotes()).toEqual([]);
  expect(store.getSnapshot().error).toBeNull();
  expect(store.isAtRisk()).toBe(false);
});

test('una nota suelta borrada en otra pestaña se vuelve a crear con el texto nuevo', async () => {
  const input = { id: 'n', type: 'page_note' as const, page: 3, note: 'Releer' };
  const { api, store, settle } = createStore([{ ...input, createdAt: DATE, updatedAt: DATE }]);
  await store.load();
  api.update.mockRejectedValueOnce(rejection(404));

  store.update('n', { note: 'Releer antes del parcial' });
  await settle();

  expect(api.create).toHaveBeenCalledExactlyOnceWith({
    ...input,
    note: 'Releer antes del parcial',
  });
  expect(store.getSnapshot().error).toBeNull();
});
