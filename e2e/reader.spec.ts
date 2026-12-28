import {
  BOOK_TITLE,
  bookText,
  firstLine,
  goToPage,
  highlights,
  openBook,
  pageInput,
  selectLine,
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

test('pasa de página con las flechas', async ({ library: page }) => {
  await openBook(page);
  const scroller = page.getByRole('region', { name: 'Páginas del libro' });
  const getScroll = () => scroller.evaluate((element) => element.scrollTop);

  await page.keyboard.press('ArrowLeft');
  expect(await getScroll()).toBe(0);
  await page.keyboard.press('ArrowRight');
  await expect(pageInput(page)).toHaveValue('2');
  await expect(bookText(page, firstLine(2))).toBeInViewport();
  const pageStart = await getScroll();

  // Desde más abajo, vuelve al principio de la misma página.
  await scroller.evaluate((element) => element.scrollBy(0, 400));
  await expect(bookText(page, firstLine(2))).not.toBeInViewport();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(getScroll).toBe(pageStart);
  await page.keyboard.press('ArrowLeft');
  await expect(pageInput(page)).toHaveValue('1');
  await expect.poll(getScroll).toBe(0);

  // Al escribir, mueven el cursor.
  await showBar(page);
  await pageInput(page).click();
  await page.keyboard.press('ArrowRight');
  await expect(pageInput(page)).toBeFocused();
  expect(await getScroll()).toBe(0);

  // La última página puede no llegar hasta arriba, pero igual se retrocede.
  await goToPage(page, 5);
  await expect(pageInput(page)).toHaveValue('5');
  await page.keyboard.press('ArrowRight');
  await expect(pageInput(page)).toHaveValue('5');
  await page.keyboard.press('ArrowLeft');
  await expect(pageInput(page)).toHaveValue('4');
});

test('muestra los atajos con ? o con el botón', async ({ library: page }) => {
  await openBook(page);
  const guide = page.getByRole('complementary', { name: 'Atajos de teclado' });

  await page.keyboard.press('?');
  await expect(guide).toBeVisible();
  await page.keyboard.press('?');
  await expect(guide).toBeHidden();

  await showBar(page);
  const button = page.getByRole('button', { name: 'Atajos de teclado' });
  await button.click();
  await expect(guide).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(guide).toBeHidden();

  // El buscador la reemplaza, y ahí el signo es texto.
  await page.keyboard.press('?');
  await page.keyboard.press('Control+f');
  await expect(guide).toBeHidden();
  const input = page.getByRole('textbox', { name: 'Buscar en el libro' });
  await expect(input).toBeFocused();
  await page.keyboard.press('?');
  await expect(input).toHaveValue('?');
  await expect(guide).toBeHidden();
});

test('se puede subrayar con la guía de atajos abierta', async ({ library: page }) => {
  await openBook(page);
  const guide = page.getByRole('complementary', { name: 'Atajos de teclado' });
  await page.keyboard.press('?');
  await selectLine(page, firstLine(1));
  await waitForSave(page, '/annotations', () => page.keyboard.press('h'));
  await expect(highlights(page)).toHaveCount(1);
  await expect(guide).toBeVisible();
});
