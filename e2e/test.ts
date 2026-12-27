import { test as base, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export { expect } from '@playwright/test';

export const PASSWORD = 'una-clave-de-prueba';

/** Un usuario nuevo por test, así no dependen entre sí. */
export const createUser = () => ({
  name: 'Ana Prueba',
  email: `${randomUUID()}@example.com`,
  password: PASSWORD,
});

export const test = base.extend<{ library: Page }>({
  /** La biblioteca vacía de un usuario recién creado. */
  library: async ({ page }, use) => {
    const response = await page.request.post('/api/auth/register', { data: createUser() });
    if (!response.ok()) throw new Error(`No se pudo crear el usuario: ${response.status()}`);
    await page.goto('/library');
    await use(page);
  },
});
