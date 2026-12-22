import { expect, test } from 'vitest';
import { parseEnv } from '../src/env';

const validEnv = { DATABASE_URL: 'postgresql://localhost/example' };

test('usa el puerto 3000 si no se indica otro', () => {
  expect(parseEnv(validEnv).PORT).toBe(3000);
});

test.each([undefined, ''])('indica qué variable obligatoria falta (%j)', (value) => {
  expect(() => parseEnv({ ...validEnv, DATABASE_URL: value })).toThrow(
    'DATABASE_URL: es obligatoria',
  );
});

test('rechaza un puerto inválido', () => {
  expect(() => parseEnv({ ...validEnv, PORT: 'abc' })).toThrow('PORT');
});
