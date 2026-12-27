import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import {
  BOOK_TITLE,
  bookText,
  firstLine,
  goToPage,
  highlights,
  openBook,
  secondLine,
  selectLine,
  waitForSave,
} from './reader-page';
import { expect, test } from './test';

test('escribe una nota sobre el texto y después la edita', async ({ library: page }) => {
  await openBook(page);
  const input = page.getByRole('textbox', { name: 'Nota', exact: true });

  await selectLine(page, firstLine(1));
  await page.keyboard.press('n');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await input.fill('Volver a leer');
  await waitForSave(page, '/annotations/', () => input.press('Enter'));
  await expect(input).toBeHidden();
  await expect(highlights(page)).toHaveCount(1);

  await page.reload();
  await page.getByRole('button', { name: 'Nota: Volver a leer' }).click();
  await expect(input).toHaveValue('Volver a leer');
  await input.fill('Ya lo entendí');
  await waitForSave(page, '/annotations/', () => input.press('Enter'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Nota: Ya lo entendí' })).toBeVisible();
});

test('N sin texto seleccionado agrega una nota a la página', async ({ library: page }) => {
  await openBook(page);
  await page.keyboard.press('n');
  const input = page.getByRole('textbox', { name: 'Nota de la página 1' });
  await expect(input).toBeFocused();
  await input.fill('Buen comienzo');
  await waitForSave(page, '/annotations', () => input.press('Enter'));

  await page.reload();
  await expect(page.getByRole('button', { name: 'Nota: Buen comienzo' })).toBeVisible();
  await expect(highlights(page)).toHaveCount(0);
});

test('B marca y desmarca la página', async ({ library: page }) => {
  await openBook(page);
  const ribbon = page.locator('.bookmark-ribbon');

  await waitForSave(page, '/annotations', () => page.keyboard.press('b'));
  await page.reload();
  await expect(ribbon).toHaveCount(1);

  await waitForSave(page, '/annotations', () => page.keyboard.press('b'));
  await page.reload();
  await expect(bookText(page, firstLine(1))).toBeVisible();
  await expect(ribbon).toHaveCount(0);
});

test('el panel lista las anotaciones, las filtra y lleva a cada una', async ({ library: page }) => {
  await openBook(page);
  await selectLine(page, firstLine(1));
  await page.keyboard.press('h');
  await selectLine(page, secondLine(1));
  await page.keyboard.press('n');
  await page.getByRole('textbox', { name: 'Nota', exact: true }).fill('Con comentario');
  await page.keyboard.press('Enter');
  await goToPage(page, 4);
  await expect(bookText(page, firstLine(4))).toBeInViewport();
  await page.keyboard.press('b');

  await page.keyboard.press('a');
  const panel = page.getByRole('complementary', { name: 'Anotaciones' });
  const entries = panel.getByRole('listitem');
  await expect(entries).toHaveCount(3);

  const types = panel.getByRole('group', { name: 'Tipo' });
  await types.getByRole('button', { name: 'Notas' }).click();
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText('Con comentario');
  await types.getByRole('button', { name: 'Marcadores' }).click();
  await expect(entries).toHaveText('MarcadorPágina 4');
  await types.getByRole('button', { name: 'Subrayados' }).click();
  await expect(entries).toHaveCount(2);
  const doubt = panel.getByRole('group', { name: 'Color' }).getByRole('button', { name: 'Duda' });
  await doubt.click();
  await expect(panel.getByText('No hay anotaciones con ese filtro.')).toBeVisible();

  // El color se combina con el tipo: para quitarlo hay que tocarlo de nuevo.
  await doubt.click();
  await types.getByRole('button', { name: 'Todo' }).click();
  await entries.filter({ hasText: 'Con comentario' }).getByRole('button').click();
  await expect(bookText(page, secondLine(1))).toBeInViewport();
});

async function exportNotes(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar a Markdown' }).click();
  const file = await download;
  return { name: file.suggestedFilename(), content: await readFile(await file.path(), 'utf8') };
}

test('exporta a Markdown las anotaciones que muestra el panel', async ({ library: page }) => {
  await openBook(page);
  await selectLine(page, firstLine(1));
  await page.keyboard.press('n');
  await page.getByRole('textbox', { name: 'Nota', exact: true }).fill('Con comentario');
  await page.keyboard.press('Enter');
  await page.keyboard.press('b');
  await page.keyboard.press('a');

  const all = await exportNotes(page);
  expect(all.name).toBe(`${BOOK_TITLE}.md`);
  expect(all.content).toContain(
    `## Página 1\n\n**Marcador**\n\n**Importante**\n\n> ${firstLine(1)}\n\nCon comentario\n`,
  );

  const panel = page.getByRole('complementary', { name: 'Anotaciones' });
  await panel.getByRole('button', { name: 'Marcadores' }).click();
  const bookmarks = await exportNotes(page);
  expect(bookmarks.content).toMatch(/## Página 1\n\n\*\*Marcador\*\*\n$/);

  await panel.getByRole('button', { name: 'Duda' }).click();
  await expect(panel.getByRole('button', { name: 'Exportar a Markdown' })).toBeDisabled();
});
