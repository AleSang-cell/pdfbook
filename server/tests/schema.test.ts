import { afterAll, beforeEach, expect, test } from 'vitest';
import { createDatabase } from '../src/db/client';
import { refreshTokens, users } from '../src/db/schema';
import { getTestDatabaseUrl } from './test-database-url';

const { db, close } = createDatabase(getTestDatabaseUrl());

beforeEach(async () => {
  await db.delete(users);
});
afterAll(close);

async function insertUser(email: string) {
  const [user] = await db
    .insert(users)
    .values({ name: 'Ana', email, passwordHash: 'hash' })
    .returning();
  return user!;
}

test('el email es único sin distinguir mayúsculas', async () => {
  await insertUser('ana@example.com');

  await expect(insertUser('ANA@example.com')).rejects.toMatchObject({
    cause: { code: '23505', constraint: 'users_email_lower_unique' },
  });
});

test('al borrar un usuario se borran sus refresh tokens', async () => {
  const user = await insertUser('ana@example.com');
  await db
    .insert(refreshTokens)
    .values({ userId: user.id, tokenHash: 'hash', expiresAt: new Date() });

  await db.delete(users);

  expect(await db.select().from(refreshTokens)).toEqual([]);
});
