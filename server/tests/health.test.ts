import { healthSchema } from '@pdfbook/shared';
import request from 'supertest';
import { afterAll, expect, test } from 'vitest';
import { createTestApp } from './test-app';

const { app, close } = createTestApp();
afterAll(close);

test('GET /health responde que el servidor está activo', async () => {
  const response = await request(app).get('/health');

  expect(response.status).toBe(200);
  expect(healthSchema.parse(response.body)).toEqual({ status: 'ok' });
});
