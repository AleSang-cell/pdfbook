import { randomBytes } from "node:crypto";
import type { AuthResponse, LoginInput, PublicUser, RegisterInput } from "@pdfbook/shared";
import argon2 from "argon2";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "../db/index.js";
import { refreshTokens, userSettings, users } from "../db/schema/index.js";
import { HttpError, invalidRefreshToken } from "../lib/http-error.js";
import {
  generateRefreshToken,
  hashRefreshToken,
  refreshTokenExpiresAt,
  signAccessToken,
} from "./tokens.js";

/** Resultado de iniciar o renovar una sesión: el body de la respuesta + el token para la cookie */
export type Session = AuthResponse & { refreshToken: string };

type UserRow = typeof users.$inferSelect;

const HASH_OPTIONS = { type: argon2.argon2id } as const;

// Hash de una contraseña al azar: el login lo verifica cuando el email no existe,
// para que la respuesta tarde lo mismo y no se pueda averiguar qué emails están registrados
const dummyHash = argon2.hash(randomBytes(32).toString("hex"), HASH_OPTIONS);

const invalidCredentials = () =>
  new HttpError(401, "INVALID_CREDENTIALS", "Email o contraseña incorrectos");

function toPublicUser(user: UserRow): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
  };
}

async function createSession(user: UserRow): Promise<Session> {
  const refreshToken = generateRefreshToken();
  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: refreshTokenExpiresAt(),
  });
  return { accessToken: await signAccessToken(user.id), user: toPublicUser(user), refreshToken };
}

export async function register(input: RegisterInput): Promise<Session> {
  const passwordHash = await argon2.hash(input.password, HASH_OPTIONS);

  const user = await db.transaction(async (tx) => {
    // onConflictDoNothing en vez de consultar antes: evita la carrera entre dos registros iguales
    const [created] = await tx
      .insert(users)
      .values({ name: input.name, email: input.email, passwordHash })
      .onConflictDoNothing({ target: users.email })
      .returning();
    if (!created) {
      throw new HttpError(409, "EMAIL_TAKEN", "Ya hay una cuenta registrada con ese email");
    }
    await tx.insert(userSettings).values({ userId: created.id });
    return created;
  });

  return createSession(user);
}

export async function login(input: LoginInput): Promise<Session> {
  const user = await db.query.users.findFirst({ where: eq(users.email, input.email) });

  if (!user) {
    await argon2.verify(await dummyHash, input.password);
    throw invalidCredentials();
  }
  if (!(await argon2.verify(user.passwordHash, input.password))) {
    throw invalidCredentials();
  }

  return createSession(user);
}

/**
 * Rota el refresh token: revoca el usado y entrega uno nuevo.
 * Si llega uno que ya estaba revocado (reuso, posible robo), revoca todas las sesiones del usuario.
 */
export async function refresh(refreshToken: string): Promise<Session> {
  const tokenHash = hashRefreshToken(refreshToken);

  // Revocar y comprobar en una sola sentencia: si llegan dos refresh iguales a la vez,
  // solo uno puede ganar
  const [rotated] = await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: refreshTokens.userId });

  if (!rotated) {
    const existing = await db.query.refreshTokens.findFirst({
      where: eq(refreshTokens.tokenHash, tokenHash),
    });
    if (existing?.revokedAt) {
      await revokeAllUserTokens(existing.userId);
    }
    throw invalidRefreshToken();
  }

  const user = await db.query.users.findFirst({ where: eq(users.id, rotated.userId) });
  if (!user) throw invalidRefreshToken();

  return createSession(user);
}

export async function logout(refreshToken: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(refreshTokens.tokenHash, hashRefreshToken(refreshToken)),
        isNull(refreshTokens.revokedAt),
      ),
    );
}

async function revokeAllUserTokens(userId: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}

export async function getPublicUser(userId: string): Promise<PublicUser | null> {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  return user ? toPublicUser(user) : null;
}
