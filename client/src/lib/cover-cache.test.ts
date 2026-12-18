import { beforeEach, describe, expect, it, vi } from "vitest";

type CoverCacheModule = typeof import("./cover-cache");

const image = () =>
  new Response(new Uint8Array([1, 2, 3]), {
    status: 200,
    headers: { "Content-Type": "image/webp" },
  });

const notFound = () =>
  new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "No se encontró" } }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });

/** Una promesa que se resuelve desde afuera: para dejar un pedido "en curso" */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

let fetchMock: ReturnType<typeof vi.fn<(input: string, init?: RequestInit) => Promise<Response>>>;
let createObjectURL: ReturnType<typeof vi.fn<(obj: Blob | MediaSource) => string>>;
let revokeObjectURL: ReturnType<typeof vi.fn<(url: string) => void>>;

/** Módulo nuevo en cada test: el caché vive en el módulo */
async function loadCache(): Promise<CoverCacheModule> {
  vi.resetModules();
  const api = await import("./api");
  api.setAccessToken("token-1");
  return import("./cover-cache");
}

const coverCalls = (bookId: string) =>
  fetchMock.mock.calls.filter(([input]) => input === `/api/books/${bookId}/cover`);

beforeEach(() => {
  fetchMock = vi.fn(() => Promise.resolve(image()));
  vi.stubGlobal("fetch", fetchMock);
  let next = 0;
  createObjectURL = vi.fn(() => `blob:portada-${++next}`);
  revokeObjectURL = vi.fn();
  vi.spyOn(URL, "createObjectURL").mockImplementation(createObjectURL);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(revokeObjectURL);
});

describe("cover-cache", () => {
  it("pide la portada con el Bearer y devuelve una object URL", async () => {
    const cache = await loadCache();

    await expect(cache.loadCover("b1")).resolves.toBe("blob:portada-1");

    const [, init] = coverCalls("b1")[0]!;
    expect(init?.headers).toMatchObject({ Authorization: "Bearer token-1" });
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(cache.peekCover("b1")).toBe("blob:portada-1");
  });

  it("pedidos simultáneos de la misma portada hacen un solo fetch", async () => {
    const cache = await loadCache();
    const response = deferred<Response>();
    fetchMock.mockImplementation(() => response.promise);

    const first = cache.loadCover("b1");
    const second = cache.loadCover("b1");
    response.resolve(image());

    await expect(Promise.all([first, second])).resolves.toEqual([
      "blob:portada-1",
      "blob:portada-1",
    ]);
    expect(coverCalls("b1")).toHaveLength(1);
    expect(createObjectURL).toHaveBeenCalledOnce();
  });

  it("una portada ya cargada no se vuelve a pedir", async () => {
    const cache = await loadCache();
    await cache.loadCover("b1");

    await expect(cache.loadCover("b1")).resolves.toBe("blob:portada-1");
    expect(coverCalls("b1")).toHaveLength(1);
  });

  it("evict revoca la URL y la próxima vez la vuelve a pedir", async () => {
    const cache = await loadCache();
    await cache.loadCover("b1");
    await cache.loadCover("b2");

    cache.evictCover("b1");

    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:portada-1");
    expect(cache.peekCover("b1")).toBeUndefined();
    expect(cache.peekCover("b2")).toBe("blob:portada-2");
    await expect(cache.loadCover("b1")).resolves.toBe("blob:portada-3");
    expect(coverCalls("b1")).toHaveLength(2);
  });

  it("clear revoca todas las URLs", async () => {
    const cache = await loadCache();
    await cache.loadCover("b1");
    await cache.loadCover("b2");

    cache.clearCovers();

    expect(revokeObjectURL.mock.calls.map(([url]) => url).sort()).toEqual([
      "blob:portada-1",
      "blob:portada-2",
    ]);
    expect(cache.peekCover("b1")).toBeUndefined();
    expect(cache.peekCover("b2")).toBeUndefined();
  });

  it("clear con un pedido en curso lo cancela y no crea una URL que nadie revoque", async () => {
    const cache = await loadCache();
    const response = deferred<Response>();
    fetchMock.mockImplementation((_input, init) => {
      init?.signal?.addEventListener("abort", () =>
        response.resolve(Promise.reject(new DOMException("Cancelado", "AbortError")) as never),
      );
      return response.promise;
    });

    const pending = cache.loadCover("b1");
    cache.clearCovers();

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(cache.peekCover("b1")).toBeUndefined();
  });

  it("si la respuesta llega después de evict, la descarta", async () => {
    const cache = await loadCache();
    const response = deferred<Response>();
    // Un fetch que ignora la cancelación y responde igual
    fetchMock.mockImplementation(() => response.promise);

    const pending = cache.loadCover("b1");
    cache.evictCover("b1");
    response.resolve(image());

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(cache.peekCover("b1")).toBeUndefined();
  });

  it("si falla, rechaza (la tarjeta deja el placeholder), no guarda nada y reintenta después", async () => {
    const cache = await loadCache();
    fetchMock.mockImplementationOnce(() => Promise.resolve(notFound()));

    await expect(cache.loadCover("b1")).rejects.toMatchObject({
      status: 404,
      error: { code: "NOT_FOUND" },
    });
    expect(cache.peekCover("b1")).toBeUndefined();
    expect(createObjectURL).not.toHaveBeenCalled();

    await expect(cache.loadCover("b1")).resolves.toBe("blob:portada-1");
    expect(coverCalls("b1")).toHaveLength(2);
  });
});

describe("coverInitial (placeholder)", () => {
  it("la primera letra o número del título, en mayúscula", async () => {
    const { coverInitial } = await loadCache();
    expect(coverInitial("el Aleph")).toBe("E");
    expect(coverInitial("«¿Ñandú?»")).toBe("Ñ");
    expect(coverInitial("1984")).toBe("1");
  });

  it("sin letras ni números, un signo de pregunta", async () => {
    const { coverInitial } = await loadCache();
    expect(coverInitial("¡¿…?!")).toBe("?");
  });
});
