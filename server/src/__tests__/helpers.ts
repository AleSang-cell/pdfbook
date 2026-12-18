import { rm } from "node:fs/promises";
import path from "node:path";
import type { AuthResponse } from "@pdfbook/shared";
import type { Response } from "supertest";
import request from "supertest";
import { expect } from "vitest";
import { app } from "../app.js";
import { env } from "../config/env.js";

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

// ---------------------------------------------------------------------------
// Libros y etiquetas

/** Registra un usuario con ese email y devuelve su access token y su id */
export async function registerUser(email: string) {
  const res = await register({ ...validUser, email });
  expect(res.status, "el registro debería responder 201").toBe(201);
  const body = res.body as AuthResponse;
  return { token: body.accessToken, userId: body.user.id };
}

export const bearer = (token: string) => `Bearer ${token}`;

/**
 * PDF mínimo válido de una página. `label` cambia el contenido (y el hash),
 * para poder subir varios libros distintos.
 */
export function makePdf(label = "PDFBOOK"): Buffer {
  const content = `BT /F1 12 Tf 20 100 Td (${label}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R " +
      "/Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

/** WebP válido de 1×1 píxel (lossless) */
export const TINY_WEBP = Buffer.from("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==", "base64");

export const validMeta = { title: "El Aleph", author: "Borges", pageCount: 1, hasText: true };

type UploadOptions = {
  file?: Buffer | null;
  cover?: Buffer | null;
  /** Objeto (se manda como JSON) o texto tal cual */
  meta?: object | string | null;
};

/** POST /books en multipart; null en un campo lo omite */
export function uploadBook(token: string, options: UploadOptions = {}) {
  const { file = makePdf(), cover = TINY_WEBP, meta = validMeta } = options;
  const req = api().post("/books").set("Authorization", bearer(token));
  if (file) req.attach("file", file, { filename: "libro.pdf", contentType: "application/pdf" });
  if (cover) req.attach("cover", cover, { filename: "tapa.webp", contentType: "image/webp" });
  if (meta !== null) req.field("meta", typeof meta === "string" ? meta : JSON.stringify(meta));
  return req;
}

/** Borra UPLOADS_DIR entero; se niega si no es una carpeta de test */
export async function clearUploads() {
  const dir = env.UPLOADS_DIR;
  if (!path.basename(dir).includes("test")) {
    throw new Error(`UPLOADS_DIR no parece de test, no se borra: ${dir}`);
  }
  await rm(dir, { recursive: true, force: true });
}
