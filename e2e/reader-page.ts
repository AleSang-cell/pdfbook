import type { Locator, Page } from '@playwright/test';
import { uploadBook } from './library-page';
import { expect } from './test';

export const BOOK_TITLE = 'Libro de prueba';
const PAGE_COUNT = 5;

/** El primer renglón de cada página: no se repite. */
export const firstLine = (page: number) => `Empieza la página ${page} del libro`;
export const secondLine = (page: number) => `Sigue el texto de la página ${page}`;

/** El texto de la página, que está invisible sobre el dibujo. */
export const bookText = (page: Page, text: string) =>
  page.locator('.textLayer').getByText(text, { exact: true });

export const pageInput = (page: Page) => page.getByRole('textbox', { name: 'Página', exact: true });
export const highlights = (page: Page) => page.locator('.highlight');
export const selectionMenu = (page: Page) => page.getByRole('group', { name: 'Texto seleccionado' });
export const highlightMenu = (page: Page) => page.getByRole('group', { name: 'Subrayado' });

/** Sube un libro de cinco páginas y lo abre. `extraLines` agrega renglones, por página. */
export async function openBook(library: Page, extraLines: Record<number, string> = {}) {
  const pages = Array.from({ length: PAGE_COUNT }, (_, index) => {
    const number = index + 1;
    return [firstLine(number), secondLine(number), extraLines[number] ?? ''];
  });
  await uploadBook(library, { title: BOOK_TITLE, pages });
  await library.getByRole('link', { name: `Leer ${BOOK_TITLE}` }).click();
  await expect(bookText(library, firstLine(1))).toBeVisible();
}

/** La barra se oculta sola: aparece al mover el mouse. */
export async function showBar(page: Page) {
  await page.mouse.move(600, 400);
  await page.mouse.move(610, 410);
  await expect(page.getByRole('banner')).toBeInViewport();
}

export async function goToPage(page: Page, number: number) {
  await showBar(page);
  await pageInput(page).fill(String(number));
  await pageInput(page).press('Enter');
}

async function getBox(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('El elemento no está en pantalla');
  return box;
}

/** Selecciona un renglón entero arrastrando el mouse. */
export async function selectLine(page: Page, text: string) {
  const { x, y, width, height } = await getBox(bookText(page, text));
  const middle = y + height / 2;
  await page.mouse.move(x + 1, middle);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, middle, { steps: 5 });
  await page.mouse.move(x + width - 1, middle, { steps: 5 });
  await page.mouse.up();
  await expect(selectionMenu(page)).toBeVisible();
}

export async function clickLine(page: Page, text: string) {
  const { x, y, width, height } = await getBox(bookText(page, text));
  await page.mouse.click(x + width / 2, y + height / 2);
}

/** Que el subrayado esté sobre su texto, y no solo en la página. */
export async function expectHighlightOver(page: Page, text: string) {
  await expect(async () => {
    const line = await getBox(bookText(page, text));
    const highlight = await getBox(highlights(page));
    expect(Math.abs(highlight.x - line.x)).toBeLessThan(5);
    expect(Math.abs(highlight.width - line.width)).toBeLessThan(10);
    const middle = line.y + line.height / 2;
    expect(highlight.y).toBeLessThan(middle);
    expect(highlight.y + highlight.height).toBeGreaterThan(middle);
  }).toPass({ timeout: 5000 });
}

/** Los cambios se ven antes de guardarse: hay que esperar al servidor para poder recargar. */
export async function waitForSave(page: Page, path: string, action: () => Promise<unknown>) {
  const response = page.waitForResponse(
    (candidate) => candidate.url().includes(path) && candidate.request().method() !== 'GET',
  );
  await action();
  expect((await response).ok()).toBe(true);
}
