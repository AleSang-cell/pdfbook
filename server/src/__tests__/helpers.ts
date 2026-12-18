import type { Response } from "supertest";
import request from "supertest";
import { expect } from "vitest";
import { app } from "../app.js";

export const api = () => request(app);

export const validUser = {
  name: "Usuaria de Prueba",
  email: "prueba@pdfbook.test",
  password: "clave-segura-123",
};

export function register(body: object = validUser) {
  return api().post("/auth/register").send(body);
}

export function login(body: object = { email: validUser.email, password: validUser.password }) {
  return api().post("/auth/login").send(body);
}

/** La cabecera Set-Cookie del refresh token, o undefined si la respuesta no la manda */
export function refreshSetCookie(res: Response): string | undefined {
  const header = res.headers["set-cookie"];
  const cookies = Array.isArray(header) ? header : header ? [header] : [];
  return cookies.find((cookie) => cookie.startsWith("refresh_token="));
}

/** Valor del refresh token que mandó la respuesta (falla el test si no hay cookie) */
export function refreshToken(res: Response): string {
  const cookie = refreshSetCookie(res);
  expect(cookie, "la respuesta debería setear la cookie refresh_token").toBeDefined();
  return decodeURIComponent(cookie!.split(";")[0]!.slice("refresh_token=".length));
}

/** Cabecera Cookie para mandar un refresh token */
export const cookieHeader = (token: string) => `refresh_token=${token}`;

export function refresh(token?: string) {
  const req = api().post("/auth/refresh");
  return token === undefined ? req : req.set("Cookie", cookieHeader(token));
}

export function logout(token?: string) {
  const req = api().post("/auth/logout");
  return token === undefined ? req : req.set("Cookie", cookieHeader(token));
}
