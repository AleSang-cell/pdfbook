import { expect, test } from 'vitest';
import { parseEnv } from '../src/env';

const validEnv = {
  DATABASE_URL: 'postgresql://localhost/example',
  JWT_SECRET: 'x'.repeat(32),
};

test('usa el puerto 3000 si no se indica otro', () => {
  expect(parseEnv(validEnv).PORT).toBe(3000);
});

test.each(['DATABASE_URL', 'JWT_SECRET'])('indica si falta %s', (name) => {
  for (const value of [undefined, '']) {
    expect(() => parseEnv({ ...validEnv, [name]: value })).toThrow(`${name}: es obligatoria`);
  }
});

test('rechaza un secreto corto para los JWT', () => {
  expect(() => parseEnv({ ...validEnv, JWT_SECRET: 'corto' })).toThrow('al menos 32 caracteres');
});

test('rechaza un puerto inválido', () => {
  expect(() => parseEnv({ ...validEnv, PORT: 'abc' })).toThrow('PORT');
});
