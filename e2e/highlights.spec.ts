import {
  bookText,
  clickLine,
  expectHighlightOver,
  firstLine,
  highlightMenu,
  highlights,
  openBook,
  secondLine,
  selectionMenu,
  selectLine,
  showBar,
  waitForSave,
} from './reader-page';
import { expect, test } from './test';

test('subraya lo seleccionado con el color elegido', async ({ library: page }) => {
  await openBook(page);
  await selectLine(page, firstLine(1));
  await waitForSave(page, '/annotations', () =>
    selectionMenu(page).getByRole('button', { name: 'Definición' }).click(),
  );
  await expect(selectionMenu(page)).toBeHidden();
  await expect(highlights(page)).toHaveAttribute('data-color', 'definition');
  await expectHighlightOver(page, firstLine(1));

  await page.reload();
  await expect(highlights(page)).toHaveAttribute('data-color', 'definition');
  await expectHighlightOver(page, firstLine(1));

  // Con otro zoom sigue sobre el mismo texto.
  const { width } = (await bookText(page, firstLine(1)).boundingBox())!;
  await showBar(page);
  await page.getByRole('button', { name: 'Ajustar a la página' }).click();
  await expect
    .poll(async () => (await bookText(page, firstLine(1)).boundingBox())?.width)
    .toBeLessThan(width * 0.9);
  await expectHighlightOver(page, firstLine(1));
});

test('H subraya con el último color usado', async ({ library: page }) => {
  await openBook(page);
  await selectLine(page, firstLine(1));
  await selectionMenu(page).getByRole('button', { name: 'Duda' }).click();
  await expect(highlights(page)).toHaveCount(1);

  await selectLine(page, secondLine(1));
  await page.keyboard.press('h');
  await expect(highlights(page)).toHaveCount(2);
  await expect(page.locator('.highlight[data-color="doubt"]')).toHaveCount(2);
});

test('cambia el color de un subrayado', async ({ library: page }) => {
  await openBook(page);
  await selectLine(page, firstLine(1));
  await waitForSave(page, '/annotations', () => page.keyboard.press('h'));
  await expect(highlights(page)).toHaveAttribute('data-color', 'important');

  await clickLine(page, firstLine(1));
  await waitForSave(page, '/annotations', () =>
    highlightMenu(page).getByRole('button', { name: 'Para repasar' }).click(),
  );
  await page.reload();
  await expect(highlights(page)).toHaveAttribute('data-color', 'review');
});

test('borra un subrayado y permite deshacerlo', async ({ library: page }) => {
  await openBook(page);
  await selectLine(page, firstLine(1));
  await waitForSave(page, '/annotations', () => page.keyboard.press('h'));

  const deleteHighlight = async () => {
    await clickLine(page, firstLine(1));
    await highlightMenu(page).getByRole('button', { name: 'Borrar' }).click();
  };
  await waitForSave(page, '/annotations', deleteHighlight);
  await expect(highlights(page)).toHaveCount(0);

  await waitForSave(page, '/annotations', () =>
    page.getByRole('button', { name: 'Deshacer' }).click(),
  );
  await expect(highlights(page)).toHaveCount(1);
  await page.reload();
  await expect(highlights(page)).toHaveCount(1);

  await waitForSave(page, '/annotations', deleteHighlight);
  await page.reload();
  await expect(bookText(page, firstLine(1))).toBeVisible();
  await expect(highlights(page)).toHaveCount(0);
});
