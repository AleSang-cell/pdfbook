import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { Database } from '../db/client';
import { refreshTokens, users } from '../db/schema';

export const REFRESH_TOKEN_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

// El token es aleatorio y largo, así que alcanza con SHA-256: no hace falta un hash lento.
function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function createRefreshToken(db: Database, userId: string) {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();

  await db
    .delete(refreshTokens)
    .where(and(eq(refreshTokens.userId, userId), lte(refreshTokens.expiresAt, now)));
  await db.insert(refreshTokens).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(now.getTime() + REFRESH_TOKEN_DURATION_MS),
  });

  return token;
}

export async function findUserByRefreshToken(db: Database, token: string) {
  const [row] = await db
    .select({ user: users })
    .from(refreshTokens)
    .innerJoin(users, eq(users.id, refreshTokens.userId))
    .where(
      and(eq(refreshTokens.tokenHash, hashToken(token)), gt(refreshTokens.expiresAt, new Date())),
    );
  return row?.user;
}

export async function deleteRefreshToken(db: Database, token: string) {
  await db.delete(refreshTokens).where(eq(refreshTokens.tokenHash, hashToken(token)));
}
