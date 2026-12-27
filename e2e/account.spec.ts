import { createUser, expect, test } from './test';

test('crea una cuenta, conserva la sesión al recargar, sale y vuelve a entrar', async ({ page }) => {
  const user = createUser();
  const emptyLibrary = page.getByText('Subí tu primer libro');

  await page.goto('/');
  await page.getByRole('link', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre').fill(user.name);
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Contraseña').fill(user.password);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(emptyLibrary).toBeVisible();
  await expect(page.getByText(user.name)).toBeVisible();

  await page.reload();
  await expect(emptyLibrary).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();
  // Sin sesión, la biblioteca no se abre ni recargando.
  await page.goto('/library');
  await expect(page).toHaveURL('/');

  await page.getByRole('link', { name: 'Entrar' }).click();
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Contraseña').fill(user.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(emptyLibrary).toBeVisible();
});

test('avisa si la contraseña es incorrecta', async ({ page }) => {
  const user = createUser();
  await page.request.post('/api/auth/register', { data: user });
  await page.context().clearCookies();

  await page.goto('/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Contraseña').fill('otra-clave-distinta');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL('/login');
});
