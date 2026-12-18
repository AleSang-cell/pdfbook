import { describe, expect, it, vi } from "vitest";

// Se ejecuta antes de los imports de abajo (y de que config/env.ts lea las variables),
// así este archivo tiene un límite bajo sin afectar a los demás
const LIMIT = vi.hoisted(() => {
  const limit = 3;
  process.env.AUTH_RATE_LIMIT_MAX = String(limit);
  return limit;
});

import argon2 from "argon2";
import { db } from "../db/index.js";
import { users } from "../db/schema/index.js";
import { login, register, validUser } from "./helpers.js";

// Los contadores del rate limit están en memoria y duran todo el archivo: el usuario del test
// de login se crea directo en la base para no gastar intentos de /auth/register
async function insertUser() {
  const passwordHash = await argon2.hash(validUser.password, { type: argon2.argon2id });
  await db.insert(users).values({ name: validUser.name, email: validUser.email, passwordHash });
}

describe("rate limit de /auth/login y /auth/register", () => {
  it("el intento número límite + 1 de login da 429", async () => {
    await insertUser();
    const wrong = { email: validUser.email, password: "otra-clave-123" };

    for (let attempt = 1; attempt <= LIMIT; attempt++) {
      expect((await login(wrong)).status).toBe(401);
    }
    const blocked = await login(wrong);

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      error: { code: "TOO_MANY_REQUESTS", message: expect.any(String) },
    });
    // Bloquea aunque la contraseña ahora sea correcta
    expect((await login()).status).toBe(429);
  });

  it("el intento número límite + 1 de registro da 429", async () => {
    for (let attempt = 1; attempt <= LIMIT; attempt++) {
      const res = await register({ ...validUser, email: `prueba${attempt}@pdfbook.test` });
      expect(res.status).toBe(201);
    }
    const blocked = await register({ ...validUser, email: "otra@pdfbook.test" });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("TOO_MANY_REQUESTS");
  });
});
