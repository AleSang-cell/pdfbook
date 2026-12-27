import type { Page } from '@playwright/test';
import { createPdf } from './pdf';

export const bookCard = (page: Page, title: string) =>
  page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });

/** Elige el archivo con el botón, como una persona, y deja abierto el diálogo de subida. */
export async function chooseFile(page: Page, name: string, buffer: Buffer) {
  const fileChooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Subir libro' }).click();
  await (await fileChooser).setFiles({ name, mimeType: 'application/pdf', buffer });
  return page.getByRole('dialog', { name: 'Subir libro' });
}

interface UploadOptions {
  title: string;
  tag?: string;
  pages?: string[][];
}

export async function uploadBook(
  page: Page,
  { title, tag, pages = [['Había una vez un libro.']] }: UploadOptions,
) {
  const dialog = await chooseFile(page, 'libro.pdf', createPdf({ title, pages }));
  if (tag) {
    const input = dialog.getByRole('textbox', { name: 'Etiquetas' });
    await input.fill(tag);
    await input.press('Enter');
  }
  await dialog.getByRole('button', { name: 'Subir', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
}
