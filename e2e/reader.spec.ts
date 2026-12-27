import {
  BOOK_TITLE,
  bookText,
  firstLine,
  goToPage,
  openBook,
  pageInput,
  showBar,
  waitForSave,
} from './reader-page';
import { expect, test } from './test';

test('va a una página y después retoma ahí', async ({ library: page }) => {
  await openBook(page);
  await waitForSave(page, '/progress', () => goToPage(page, 4));
  await expect(bookText(page, firstLine(4))).toBeInViewport();
  await expect(pageInput(page)).toHaveValue('4');

  await showBar(page);
  await page.getByRole('link', { name: 'Volver a la biblioteca' }).click();
  await expect(page.getByRole('progressbar', { name: `Progreso de ${BOOK_TITLE}` })).toBeVisible();
  await page.reload();
  await page.getByRole('link', { name: `Leer ${BOOK_TITLE}` }).click();
  await expect(bookText(page, firstLine(4))).toBeInViewport();
  await expect(pageInput(page)).toHaveValue('4');
});

test('avisa si la página no existe', async ({ library: page }) => {
  await openBook(page);
  await goToPage(page, 9);
  await expect(page.getByRole('alert')).toHaveText('Escribí un número del 1 al 5.');
  await expect(bookText(page, firstLine(1))).toBeInViewport();
});

test('busca en todo el libro con Ctrl+F', async ({ library: page }) => {
  await openBook(page, { 2: 'Acá hay un murciélago', 5: 'Otro murciélago dormido' });
  const search = page.getByRole('search');

  await page.keyboard.press('Control+f');
  const input = search.getByRole('textbox', { name: 'Buscar en el libro' });
  await expect(input).toBeFocused();
  // Sin tilde, también lo encuentra.
  await input.fill('murcielago');
  await expect(search.getByRole('status')).toHaveText('1 de 2');
  await expect(bookText(page, 'Acá hay un murciélago')).toBeInViewport();

  await input.press('Enter');
  await expect(search.getByRole('status')).toHaveText('2 de 2');
  await expect(bookText(page, 'Otro murciélago dormido')).toBeInViewport();

  await input.fill('ornitorrinco');
  await expect(search.getByRole('status')).toHaveText('Sin resultados');
  await input.press('Escape');
  await expect(search).toBeHidden();
});

test('conserva el tema elegido', async ({ library: page }) => {
  await openBook(page);
  const reader = page.locator('.reader');
  await expect(reader).toHaveAttribute('data-theme', 'light');

  await showBar(page);
  await waitForSave(page, '/settings', () => page.getByRole('button', { name: 'Oscuro' }).click());
  await expect(reader).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(reader).toHaveAttribute('data-theme', 'dark');
});
