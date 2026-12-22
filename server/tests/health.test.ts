import { healthSchema } from '@pdfbook/shared';
import request from 'supertest';
import { expect, test } from 'vitest';
import { createApp } from '../src/app';

test('GET /health responde que el servidor está activo', async () => {
  const response = await request(createApp()).get('/health');

  expect(response.status).toBe(200);
  expect(healthSchema.parse(response.body)).toEqual({ status: 'ok' });
});
