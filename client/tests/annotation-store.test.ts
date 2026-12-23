import type { Annotation, CreateAnnotationInput } from '@pdfbook/shared';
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
    remove: vi.fn<(id: string) => Promise<void>>(async () => {}),
  };
  const onPendingChange = vi.fn<(hasPending: boolean) => void>();
  const store = createAnnotationStore(api, onPendingChange);
  const getPages = () => store.getSnapshot().annotations.map(({ page }) => page);
  const settle = () => vi.advanceTimersByTimeAsync(0);
  return { api, store, onPendingChange, getPages, settle };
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
