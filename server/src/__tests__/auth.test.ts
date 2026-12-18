import type { ApiError, AuthResponse, PublicUser } from "@pdfbook/shared";
import { eq } from "drizzle-orm";
import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { db } from "../db/index.js";
import { refreshTokens, userSettings, users } from "../db/schema/index.js";
import { hashRefreshToken } from "../services/tokens.js";
import {
  api,
  login,
  logout,
  refresh,
  refreshSetCookie,
  refreshToken,
  register,
  validUser,
} from "./helpers.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function tokensOf(userId: string) {
  return db.select().from(refreshTokens).where(eq(refreshTokens.userId, userId));
}

function expectAuthResponse(body: AuthResponse, email = validUser.email) {
  expect(body).toEqual({
    accessToken: expect.any(String),
    user: {
      id: expect.stringMatching(UUID),
      name: validUser.name,
      email,
      createdAt: expect.any(String),
    },
  });
}

describe("POST /auth/register", () => {
  it("responde 201 con AuthResponse y la cookie httpOnly del refresh token", async () => {
    const res = await register();

    expect(res.status).toBe(201);
    expectAuthResponse(res.body);
    const cookie = refreshSetCookie(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).toMatch(/Max-Age=2592000/);
  });

  it("responde 409 si el email ya está registrado", async () => {
    await register();
    const res = await register({ ...validUser, name: "Otra persona" });

    expect(res.status).toBe(409);
    expect(res.body).toEqual<ApiError>({
      error: { code: "EMAIL_TAKEN", message: expect.any(String) },
    });
    expect(refreshSetCookie(res)).toBeUndefined();
  });

  it("guarda el email sin espacios y en minúsculas", async () => {
    const res = await register({ ...validUser, email: "  PRUEBA@PDFBook.Test " });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("prueba@pdfbook.test");
    const [row] = await db.select().from(users).where(eq(users.id, res.body.user.id));
    expect(row?.email).toBe("prueba@pdfbook.test");

    // Con otra combinación de mayúsculas es el mismo email
    expect((await register({ ...validUser, email: "Prueba@pdfbook.test" })).status).toBe(409);
  });

  it("responde 400 con el detalle por campo si los datos son inválidos", async () => {
    const res = await register({ name: "", email: "no-es-un-email", password: "corta" });

    expect(res.status).toBe(400);
    expect(res.body).toEqual<ApiError>({
      error: {
        code: "VALIDATION_ERROR",
        message: expect.any(String),
        details: {
          name: [expect.any(String)],
          email: [expect.any(String)],
          password: [expect.any(String)],
        },
      },
    });
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("crea la fila de user_settings con los valores por defecto", async () => {
    const res = await register();

    const settings = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, res.body.user.id));
    expect(settings).toEqual([expect.objectContaining({ theme: "light", zoomMode: "fit_width" })]);
  });
});

describe("POST /auth/login", () => {
  it("responde 200 con AuthResponse y la cookie", async () => {
    await register();
    const res = await login();

    expect(res.status).toBe(200);
    expectAuthResponse(res.body);
    expect(refreshSetCookie(res)).toMatch(/HttpOnly/);
  });

  it("acepta el email con mayúsculas y espacios", async () => {
    await register();
    const res = await login({ email: " PRUEBA@pdfbook.TEST", password: validUser.password });

    expect(res.status).toBe(200);
  });

  it("da el mismo 401 con contraseña incorrecta y con email inexistente", async () => {
    await register();
    const wrongPassword = await login({ email: validUser.email, password: "otra-clave-123" });
    const unknownEmail = await login({ email: "nadie@pdfbook.test", password: "otra-clave-123" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual<ApiError>({
      error: { code: "INVALID_CREDENTIALS", message: "Email o contraseña incorrectos" },
    });
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(refreshSetCookie(wrongPassword)).toBeUndefined();
    expect(refreshSetCookie(unknownEmail)).toBeUndefined();
  });
});

describe("GET /auth/me", () => {
  const me = (token?: string) => {
    const req = api().get("/auth/me");
    return token === undefined ? req : req.set("Authorization", `Bearer ${token}`);
  };

  it("responde 200 con el PublicUser si el token es válido", async () => {
    const { body } = await register();
    const res = await me(body.accessToken);

    expect(res.status).toBe(200);
    expect(res.body).toEqual<PublicUser>(body.user);
  });

  it("nunca incluye el hash de la contraseña", async () => {
    const { body } = await register();
    const res = await me(body.accessToken);

    expect(Object.keys(res.body).sort()).toEqual(["createdAt", "email", "id", "name"]);
    expect(res.text).not.toMatch(/password|argon2/i);
  });

  it("responde 401 sin token", async () => {
    const res = await me();

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("responde 401 con un token inválido", async () => {
    const { body } = await register();
    // Firma alterada: mismo header y payload, otra firma
    const [header, payload] = body.accessToken.split(".");
    const forged = `${header}.${payload}.${"A".repeat(43)}`;

    expect((await me("no-es-un-jwt")).status).toBe(401);
    expect((await me(forged)).status).toBe(401);
  });

  it("responde 401 con un token vencido", async () => {
    const { body } = await register();
    const now = Math.floor(Date.now() / 1000);
    const expired = await new SignJWT()
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(body.user.id)
      .setIssuedAt(now - 3600)
      .setExpirationTime(now - 60)
      .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET));

    const res = await me(expired);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });
});

describe("POST /auth/refresh", () => {
  it("devuelve un access token nuevo y cambia la cookie", async () => {
    const registered = await register();
    const oldToken = refreshToken(registered);

    const res = await refresh(oldToken);

    expect(res.status).toBe(200);
    expectAuthResponse(res.body);
    const newToken = refreshToken(res);
    expect(newToken).not.toBe(oldToken);
    // El access token nuevo funciona
    const me = await api().get("/auth/me").set("Authorization", `Bearer ${res.body.accessToken}`);
    expect(me.status).toBe(200);
  });

  it("responde 401 y borra la cookie si no hay cookie o el token no existe", async () => {
    for (const res of [await refresh(), await refresh("token-que-no-existe")]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("INVALID_REFRESH_TOKEN");
      expect(refreshSetCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
    }
  });

  it("responde 401 si el token venció", async () => {
    const registered = await register();
    const token = refreshToken(registered);
    await db
      .update(refreshTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(refreshTokens.tokenHash, hashRefreshToken(token)));

    const res = await refresh(token);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_REFRESH_TOKEN");
  });

  it("reusar un token ya rotado da 401 y revoca todos los tokens del usuario", async () => {
    const registered = await register();
    const userId: string = registered.body.user.id;
    const oldToken = refreshToken(registered);
    // Otra sesión (otro dispositivo) del mismo usuario
    const otherSession = refreshToken(await login());
    const rotated = refreshToken(await refresh(oldToken));
    expect((await tokensOf(userId)).filter((t) => t.revokedAt === null)).toHaveLength(2);

    const reuse = await refresh(oldToken);

    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe("INVALID_REFRESH_TOKEN");
    const tokens = await tokensOf(userId);
    expect(tokens).toHaveLength(3);
    expect(tokens.every((t) => t.revokedAt !== null)).toBe(true);
    // Ni el token rotado ni la otra sesión sirven más
    expect((await refresh(rotated)).status).toBe(401);
    expect((await refresh(otherSession)).status).toBe(401);
  });

  it("con dos refresh en paralelo con la misma cookie, uno da 200 y el otro 401", async () => {
    // Documenta el comportamiento actual, no uno deseado: el refresh revoca el token usado
    // en una sola sentencia, así que solo un pedido puede ganar. El otro llega con un token
    // ya revocado, se toma como reuso y revoca todas las sesiones del usuario (según el
    // orden en que terminen, puede revocar también el token nuevo que recibió el ganador).
    // Por eso el client tiene que coordinar los refresh: uno solo a la vez, compartido entre
    // pedidos y entre pestañas (ej. con un lock o BroadcastChannel).
    const token = refreshToken(await register());

    const results = await Promise.all([refresh(token), refresh(token)]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 401]);
  });
});

describe("POST /auth/logout", () => {
  it("responde 204, revoca el token y borra la cookie", async () => {
    const registered = await register();
    const token = refreshToken(registered);

    const res = await logout(token);

    expect(res.status).toBe(204);
    expect(refreshSetCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
    const [row] = await tokensOf(registered.body.user.id);
    expect(row?.revokedAt).not.toBeNull();
  });

  it("responde 204 sin sesión", async () => {
    const res = await logout();

    expect(res.status).toBe(204);
  });

  it("después del logout, el refresh da 401", async () => {
    const token = refreshToken(await register());
    await logout(token);

    const res = await refresh(token);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_REFRESH_TOKEN");
  });
});

describe("datos guardados en la base", () => {
  it("la contraseña se guarda hasheada con argon2id", async () => {
    await register();
    const [row] = await db.select().from(users).where(eq(users.email, validUser.email));

    expect(row?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row?.passwordHash).not.toContain(validUser.password);
  });

  it("el refresh token se guarda como hash SHA-256, nunca en texto plano", async () => {
    const registered = await register();
    const token = refreshToken(registered);
    const [row] = await tokensOf(registered.body.user.id);

    expect(row?.tokenHash).not.toBe(token);
    expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.tokenHash).toBe(hashRefreshToken(token));
  });
});
