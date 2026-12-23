import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { Database } from '../db/client';
import { refreshTokens, users } from '../db/schema';

export const REFRESH_TOKEN_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

// El token es aleatorio y largo, así que alcanza con SHA-256: no hace falta un hash lento.
function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function getNewExpiration() {
  return new Date(Date.now() + REFRESH_TOKEN_DURATION_MS);
}

export async function createRefreshToken(db: Database, userId: string) {
  const token = randomBytes(32).toString('base64url');

  await db
    .delete(refreshTokens)
    .where(and(eq(refreshTokens.userId, userId), lte(refreshTokens.expiresAt, new Date())));
  await db.insert(refreshTokens).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt: getNewExpiration(),
  });

  return token;
}

/**
 * Vuelve a contar los 30 días de un token vigente y devuelve su usuario.
 * El token no cambia: con varias pestañas abiertas, rotarlo podría cerrarle la sesión a otra.
 */
export async function renewRefreshToken(db: Database, token: string) {
  const [row] = await db
    .update(refreshTokens)
    .set({ expiresAt: getNewExpiration() })
    .from(users)
    .where(
      and(
        eq(users.id, refreshTokens.userId),
        eq(refreshTokens.tokenHash, hashToken(token)),
        gt(refreshTokens.expiresAt, new Date()),
      ),
    )
    .returning({ user: users });
  return row?.user;
}

export async function deleteRefreshToken(db: Database, token: string) {
  await db.delete(refreshTokens).where(eq(refreshTokens.tokenHash, hashToken(token)));
}
