import type { AuthResponse } from "@pdfbook/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

type ApiModule = typeof import("./api");

const user = {
  id: "0190a000-0000-7000-8000-000000000000",
  name: "Usuaria",
  email: "usuaria@pdfbook.test",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const unauthorized = () =>
  json(401, {
    error: { code: "UNAUTHORIZED", message: "Tenés que iniciar sesión para continuar" },
  });

const session = (accessToken: string): AuthResponse => ({ accessToken, user });

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** navigator.locks simulado: un lock exclusivo que ejecuta los pedidos de a uno, en orden */
function createLocks() {
  let tail: Promise<unknown> = Promise.resolve();
  const request = vi.fn((_name: string, callback: () => Promise<unknown>) => {
    const run = tail.then(() => callback());
    tail = run.catch(() => undefined);
    return run;
  });
  return { request };
}

type FetchHandler = (path: string, init: RequestInit) => Promise<Response> | Response;

function mockFetch(handler: FetchHandler) {
  const fetchMock = vi.fn((input: string | URL | Request, init: RequestInit = {}) =>
    Promise.resolve(handler(String(input), init)),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const authHeader = (init: RequestInit | undefined) =>
  (init?.headers as Record<string, string> | undefined)?.Authorization;

const callsTo = (fetchMock: ReturnType<typeof mockFetch>, path: string) =>
  fetchMock.mock.calls.filter(([input]) => String(input) === path);

/** Módulo nuevo en cada test: el access token y el refresh en curso viven en el módulo */
async function loadApi(): Promise<ApiModule> {
  vi.resetModules();
  return import("./api");
}

let locks: ReturnType<typeof createLocks>;

beforeEach(() => {
  locks = createLocks();
  vi.stubGlobal("navigator", { locks });
});

describe("apiFetch", () => {
  it("manda el access token, las cookies y el body como JSON", async () => {
    const api = await loadApi();
    api.setAccessToken("token-1");
    const fetchMock = mockFetch(() => json(200, { ok: true }));

    await expect(api.apiFetch("/books", { method: "POST", json: { a: 1 } })).resolves.toEqual({
      ok: true,
    });

    const [input, init] = fetchMock.mock.calls[0]!;
    expect(input).toBe("/api/books");
    expect(init?.credentials).toBe("same-origin");
    expect(init?.body).toBe('{"a":1}');
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer token-1",
      "Content-Type": "application/json",
    });
  });

  it("convierte las respuestas de error en ApiRequestError con el ApiError del server", async () => {
    const api = await loadApi();
    mockFetch(() => json(409, { error: { code: "EMAIL_TAKEN", message: "Ya existe" } }));

    const error = await api.apiFetch("/auth/register", { method: "POST" }).catch((e) => e);

    expect(error).toBeInstanceOf(api.ApiRequestError);
    expect(error).toMatchObject({
      status: 409,
      error: { code: "EMAIL_TAKEN", message: "Ya existe" },
    });
  });

  it("si la respuesta de error no es un ApiError, usa INTERNAL_ERROR", async () => {
    const api = await loadApi();
    mockFetch(() => new Response("<html>Bad Gateway</html>", { status: 502 }));

    await expect(api.apiFetch("/books")).rejects.toMatchObject({
      status: 502,
      error: { code: "INTERNAL_ERROR" },
    });
  });

  it("si no hay conexión, da NETWORK_ERROR con status 0", async () => {
    const api = await loadApi();
    mockFetch(() => Promise.reject(new TypeError("Failed to fetch")));

    await expect(api.apiFetch("/books")).rejects.toMatchObject({
      status: 0,
      error: { code: "NETWORK_ERROR" },
    });
  });
});

describe("refresh ante un 401", () => {
  it("con 3 llamadas en paralelo que reciben 401, hace un solo refresh y reintenta las 3", async () => {
    const api = await loadApi();
    api.setAccessToken("vencido");
    const fetchMock = mockFetch(async (path, init) => {
      if (path === "/api/auth/refresh") {
        await wait(10);
        return json(200, session("nuevo"));
      }
      return authHeader(init) === "Bearer nuevo" ? json(200, { path }) : unauthorized();
    });

    const results = await Promise.all([
      api.apiFetch("/books"),
      api.apiFetch("/tags"),
      api.apiFetch("/settings"),
    ]);

    expect(results).toEqual([
      { path: "/api/books" },
      { path: "/api/tags" },
      { path: "/api/settings" },
    ]);
    expect(callsTo(fetchMock, "/api/auth/refresh")).toHaveLength(1);
    expect(locks.request).toHaveBeenCalledTimes(1);
    expect(locks.request).toHaveBeenCalledWith("pdfbook-auth-refresh", expect.any(Function));
    for (const path of ["/api/books", "/api/tags", "/api/settings"]) {
      const calls = callsTo(fetchMock, path);
      expect(calls.map(([, init]) => authHeader(init))).toEqual(["Bearer vencido", "Bearer nuevo"]);
    }
  });

  it("si el refresh falla, cierra la sesión local y no reintenta", async () => {
    const api = await loadApi();
    api.setAccessToken("vencido");
    const onExpired = vi.fn();
    api.setSessionExpiredHandler(onExpired);
    const fetchMock = mockFetch((path) =>
      path === "/api/auth/refresh"
        ? json(401, { error: { code: "INVALID_REFRESH_TOKEN", message: "Tu sesión expiró" } })
        : unauthorized(),
    );

    await expect(api.apiFetch("/books")).rejects.toMatchObject({ status: 401 });

    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(callsTo(fetchMock, "/api/books")).toHaveLength(1);
    expect(callsTo(fetchMock, "/api/auth/refresh")).toHaveLength(1);
    // El token se borró de memoria: la próxima llamada va sin Authorization
    await api.apiFetch("/books").catch(() => undefined);
    expect(authHeader(callsTo(fetchMock, "/api/books")[1]?.[1])).toBeUndefined();
  });

  it("si el reintento vuelve a dar 401, no hace un segundo refresh", async () => {
    const api = await loadApi();
    api.setAccessToken("vencido");
    const fetchMock = mockFetch((path) =>
      path === "/api/auth/refresh" ? json(200, session("nuevo")) : unauthorized(),
    );

    await expect(api.apiFetch("/books")).rejects.toMatchObject({ status: 401 });

    expect(callsTo(fetchMock, "/api/books")).toHaveLength(2);
    expect(callsTo(fetchMock, "/api/auth/refresh")).toHaveLength(1);
  });

  it.each(["/auth/login", "/auth/register", "/auth/refresh"])(
    "un 401 de %s no dispara un refresh",
    async (path) => {
      const api = await loadApi();
      const onExpired = vi.fn();
      api.setSessionExpiredHandler(onExpired);
      const fetchMock = mockFetch(() =>
        json(401, {
          error: { code: "INVALID_CREDENTIALS", message: "Email o contraseña incorrectos" },
        }),
      );

      await expect(api.apiFetch(path, { method: "POST" })).rejects.toMatchObject({
        status: 401,
        error: { code: "INVALID_CREDENTIALS" },
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(locks.request).not.toHaveBeenCalled();
      expect(onExpired).not.toHaveBeenCalled();
    },
  );
});

describe("refreshSession", () => {
  it("dos llamadas a la vez (ej. el doble efecto de StrictMode) hacen un solo pedido", async () => {
    const api = await loadApi();
    const fetchMock = mockFetch(async () => {
      await wait(10);
      return json(200, session("nuevo"));
    });

    const [first, second] = await Promise.all([api.refreshSession(), api.refreshSession()]);

    expect(first).toEqual(session("nuevo"));
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("devuelve null si no hay sesión (401)", async () => {
    const api = await loadApi();
    mockFetch(() =>
      json(401, { error: { code: "INVALID_REFRESH_TOKEN", message: "Tu sesión expiró" } }),
    );

    await expect(api.refreshSession()).resolves.toBeNull();
  });

  it("entre pestañas, los refresh pasan por el lock y nunca se superponen", async () => {
    // Dos instancias del módulo = dos pestañas que comparten navigator.locks y la cookie
    const tabA = await loadApi();
    const tabB = await loadApi();
    let cookie = 1;
    let inFlight = 0;
    let maxInFlight = 0;
    const fetchMock = mockFetch(async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      const used = cookie;
      await wait(10);
      cookie++; // el server rota la cookie
      inFlight--;
      return json(200, session(`token-con-cookie-${used}`));
    });

    const [a, b] = await Promise.all([tabA.refreshSession(), tabB.refreshSession()]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(maxInFlight).toBe(1);
    // La segunda pestaña usó la cookie que dejó la primera
    expect([a?.accessToken, b?.accessToken].sort()).toEqual([
      "token-con-cookie-1",
      "token-con-cookie-2",
    ]);
  });
});

/** XMLHttpRequest simulado: cada send() se pasa al handler del test, que decide la respuesta */
class FakeXhr {
  static handler: (xhr: FakeXhr) => void = () => undefined;
  static instances: FakeXhr[] = [];

  method = "";
  url = "";
  headers: Record<string, string> = {};
  body: unknown;
  status = 0;
  responseText = "";
  aborted = false;
  upload: { onprogress: ((event: ProgressEventInit) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  send(body: unknown) {
    this.body = body;
    FakeXhr.instances.push(this);
    FakeXhr.handler(this);
  }

  abort() {
    this.aborted = true;
    this.onabort?.();
  }

  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total });
  }

  reply(status: number, body: unknown) {
    this.status = status;
    this.responseText = typeof body === "string" ? body : JSON.stringify(body);
    this.onload?.();
  }

  failNetwork() {
    this.onerror?.();
  }
}

function mockXhr(handler: (xhr: FakeXhr) => void) {
  FakeXhr.instances = [];
  // Responde en una tarea aparte, como un XHR real
  FakeXhr.handler = (xhr) => setTimeout(() => handler(xhr), 0);
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  return FakeXhr.instances;
}

const formData = () => {
  const form = new FormData();
  form.append("meta", "{}");
  return form;
};

describe("apiUpload", () => {
  it("manda el FormData por POST con el prefijo y el access token, y devuelve el JSON", async () => {
    const api = await loadApi();
    api.setAccessToken("token-1");
    const xhrs = mockXhr((xhr) => xhr.reply(201, { id: "libro" }));
    const form = formData();

    await expect(api.apiUpload("/books", form)).resolves.toEqual({ id: "libro" });

    expect(xhrs).toHaveLength(1);
    expect(xhrs[0]).toMatchObject({ method: "POST", url: "/api/books", body: form });
    expect(xhrs[0]!.headers).toEqual({
      Accept: "application/json",
      Authorization: "Bearer token-1",
    });
  });

  it("informa el progreso como fracción de 0 a 1", async () => {
    const api = await loadApi();
    mockXhr((xhr) => {
      xhr.progress(0, 200);
      xhr.progress(50, 200);
      xhr.progress(200, 200);
      xhr.reply(201, {});
    });
    const onProgress = vi.fn();

    await api.apiUpload("/books", formData(), { onProgress });

    expect(onProgress.mock.calls.map(([fraction]) => fraction)).toEqual([0, 0.25, 1]);
  });

  it("convierte las respuestas de error en ApiRequestError con el ApiError del server", async () => {
    const api = await loadApi();
    mockXhr((xhr) =>
      xhr.reply(409, {
        error: { code: "DUPLICATE_BOOK", message: "Ya existe", details: { bookId: "b1" } },
      }),
    );

    const error = await api.apiUpload("/books", formData()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(api.ApiRequestError);
    expect(error).toMatchObject({
      status: 409,
      error: { code: "DUPLICATE_BOOK", details: { bookId: "b1" } },
    });
  });

  it("si la respuesta de error no es un ApiError, usa INTERNAL_ERROR", async () => {
    const api = await loadApi();
    mockXhr((xhr) => xhr.reply(502, "<html>Bad Gateway</html>"));

    await expect(api.apiUpload("/books", formData())).rejects.toMatchObject({
      status: 502,
      error: { code: "INTERNAL_ERROR" },
    });
  });

  it("si no hay respuesta, da NETWORK_ERROR con status 0", async () => {
    const api = await loadApi();
    mockXhr((xhr) => xhr.failNetwork());

    await expect(api.apiUpload("/books", formData())).rejects.toMatchObject({
      status: 0,
      error: { code: "NETWORK_ERROR" },
    });
  });

  it("ante un 401 renueva la sesión y vuelve a mandar el mismo FormData una vez", async () => {
    const api = await loadApi();
    api.setAccessToken("vencido");
    const fetchMock = mockFetch(() => json(200, session("nuevo")));
    const xhrs = mockXhr((xhr) =>
      xhr.headers.Authorization === "Bearer nuevo"
        ? xhr.reply(201, { id: "libro" })
        : xhr.reply(401, {
            error: { code: "UNAUTHORIZED", message: "Tenés que iniciar sesión para continuar" },
          }),
    );
    const form = formData();

    await expect(api.apiUpload("/books", form)).resolves.toEqual({ id: "libro" });

    expect(callsTo(fetchMock, "/api/auth/refresh")).toHaveLength(1);
    expect(xhrs.map((xhr) => xhr.headers.Authorization)).toEqual([
      "Bearer vencido",
      "Bearer nuevo",
    ]);
    expect(xhrs[1]!.body).toBe(form);
  });

  it("ante un 401 sin sesión que renovar, cierra la sesión local y no reintenta", async () => {
    const api = await loadApi();
    api.setAccessToken("vencido");
    const onExpired = vi.fn();
    api.setSessionExpiredHandler(onExpired);
    mockFetch(() =>
      json(401, { error: { code: "INVALID_REFRESH_TOKEN", message: "Tu sesión expiró" } }),
    );
    const xhrs = mockXhr((xhr) =>
      xhr.reply(401, {
        error: { code: "UNAUTHORIZED", message: "Tenés que iniciar sesión para continuar" },
      }),
    );

    await expect(api.apiUpload("/books", formData())).rejects.toMatchObject({ status: 401 });

    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(xhrs).toHaveLength(1);
  });

  it("con el signal abortado cancela el XHR y rechaza con AbortError", async () => {
    const api = await loadApi();
    const controller = new AbortController();
    // No responde nunca: se cancela a mitad de la subida
    const xhrs = mockXhr((xhr) => {
      xhr.progress(10, 100);
      controller.abort();
    });

    const error = await api
      .apiUpload("/books", formData(), { signal: controller.signal })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(DOMException);
    expect((error as DOMException).name).toBe("AbortError");
    expect(xhrs[0]!.aborted).toBe(true);
  });

  it("si el signal ya estaba abortado, no manda nada", async () => {
    const api = await loadApi();
    const xhrs = mockXhr((xhr) => xhr.reply(201, {}));
    const controller = new AbortController();
    controller.abort();

    await expect(
      api.apiUpload("/books", formData(), { signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(xhrs).toHaveLength(0);
  });
});

describe("apiFetchBlob", () => {
  const image = () =>
    new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { "Content-Type": "image/webp" },
    });

  it("pide con el prefijo y el access token, y devuelve el cuerpo como Blob", async () => {
    const api = await loadApi();
    api.setAccessToken("token-1");
    const fetchMock = mockFetch(() => image());

    const blob = await api.apiFetchBlob("/books/b1/cover");

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("image/webp");
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([1, 2, 3]);
    const [input, init] = fetchMock.mock.calls[0]!;
    expect(input).toBe("/api/books/b1/cover");
    expect(init?.credentials).toBe("same-origin");
    expect(init?.headers).toMatchObject({ Accept: "*/*", Authorization: "Bearer token-1" });
  });

  it("ante un 401 renueva la sesión una vez y reintenta con el token nuevo", async () => {
    const api = await loadApi();
    api.setAccessToken("vencido");
    const fetchMock = mockFetch((path, init) => {
      if (path === "/api/auth/refresh") return json(200, session("nuevo"));
      return authHeader(init) === "Bearer nuevo" ? image() : unauthorized();
    });

    await expect(api.apiFetchBlob("/books/b1/cover")).resolves.toBeInstanceOf(Blob);

    expect(callsTo(fetchMock, "/api/auth/refresh")).toHaveLength(1);
    expect(callsTo(fetchMock, "/api/books/b1/cover").map(([, init]) => authHeader(init))).toEqual([
      "Bearer vencido",
      "Bearer nuevo",
    ]);
  });

  it("si el refresh falla, cierra la sesión local y rechaza con el 401", async () => {
    const api = await loadApi();
    api.setAccessToken("vencido");
    const onExpired = vi.fn();
    api.setSessionExpiredHandler(onExpired);
    mockFetch((path) =>
      path === "/api/auth/refresh"
        ? json(401, { error: { code: "INVALID_REFRESH_TOKEN", message: "Sesión vencida" } })
        : unauthorized(),
    );

    await expect(api.apiFetchBlob("/books/b1/cover")).rejects.toMatchObject({ status: 401 });
    expect(onExpired).toHaveBeenCalledOnce();
  });

  it("convierte las respuestas de error en ApiRequestError", async () => {
    const api = await loadApi();
    mockFetch(() => json(404, { error: { code: "NOT_FOUND", message: "No se encontró" } }));

    const error = await api.apiFetchBlob("/books/b1/cover").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(api.ApiRequestError);
    expect(error).toMatchObject({ status: 404, error: { code: "NOT_FOUND" } });
  });

  it("si no hay conexión, da NETWORK_ERROR; si se cancela, deja pasar el AbortError", async () => {
    const api = await loadApi();
    mockFetch(() => Promise.reject(new TypeError("Failed to fetch")));
    await expect(api.apiFetchBlob("/books/b1/cover")).rejects.toMatchObject({
      status: 0,
      error: { code: "NETWORK_ERROR" },
    });

    mockFetch(() => Promise.reject(new DOMException("Cancelado", "AbortError")));
    await expect(api.apiFetchBlob("/books/b1/cover")).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});
