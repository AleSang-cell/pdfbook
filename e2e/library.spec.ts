import { bookCard, chooseFile, uploadBook } from './library-page';
import { createPdf } from './pdf';
import { expect, test } from './test';

test('sube un PDF con el título, el autor y la portada que propone', async ({ library }) => {
  const pdf = createPdf({ title: 'Cuentos', author: 'Ana Autora', pages: [['Había una vez']] });
  const dialog = await chooseFile(library, 'archivo.pdf', pdf);
  await expect(dialog.getByLabel('Título')).toHaveValue('Cuentos');
  await expect(dialog.getByLabel('Autor')).toHaveValue('Ana Autora');
  await expect(dialog.getByText('Este PDF no tiene texto')).toBeHidden();
  await dialog.getByRole('button', { name: 'Subir', exact: true }).click();
  await expect(dialog).toBeHidden();

  // También después de recargar: quedó guardado en el servidor.
  await library.reload();
  const card = bookCard(library, 'Cuentos');
  await expect(card.getByText('Ana Autora')).toBeVisible();
  await expect
    .poll(() => card.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
});

test('avisa que un libro ya está en la biblioteca', async ({ library }) => {
  const pages = [['El mismo archivo']];
  await uploadBook(library, { title: 'Repetido', pages });

  const dialog = await chooseFile(library, 'copia.pdf', createPdf({ title: 'Repetido', pages }));
  await expect(dialog.getByRole('alert')).toHaveText(
    'Ese libro ya está en tu biblioteca: «Repetido».',
  );
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(bookCard(library, 'Repetido')).toHaveCount(1);
});

test('rechaza un archivo que no es un PDF', async ({ library }) => {
  const dialog = await chooseFile(library, 'roto.pdf', Buffer.from('esto no es un PDF'));
  await expect(dialog.getByRole('alert')).toHaveText('El archivo está dañado o no es un PDF.');
});

test('corrige el título y el autor de un libro', async ({ library }) => {
  await uploadBook(library, { title: 'Titulo mal' });

  await library.getByRole('button', { name: 'Editar Titulo mal' }).click();
  const dialog = library.getByRole('dialog', { name: 'Editar libro' });
  await dialog.getByLabel('Título').fill('Título bien');
  await dialog.getByLabel('Autor').fill('Otra Autora');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();

  await library.reload();
  await expect(bookCard(library, 'Título bien').getByText('Otra Autora')).toBeVisible();
  await expect(bookCard(library, 'Titulo mal')).toHaveCount(0);
});

test('filtra los libros por etiqueta', async ({ library }) => {
  await uploadBook(library, { title: 'Novela larga', tag: 'novela' });
  await uploadBook(library, { title: 'Manual técnico', tag: 'estudio' });

  const filter = library.getByRole('group', { name: 'Filtrar por etiqueta' });
  await filter.getByRole('button', { name: 'novela' }).click();
  await expect(bookCard(library, 'Novela larga')).toBeVisible();
  await expect(bookCard(library, 'Manual técnico')).toBeHidden();

  await filter.getByRole('button', { name: 'Todos' }).click();
  await expect(bookCard(library, 'Manual técnico')).toBeVisible();
});

test('borra un libro después de confirmar', async ({ library }) => {
  await uploadBook(library, { title: 'Para borrar' });
  const dialog = library.getByRole('dialog', { name: '¿Borrar este libro?' });

  await library.getByRole('button', { name: 'Borrar Para borrar' }).click();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(bookCard(library, 'Para borrar')).toBeVisible();

  await library.getByRole('button', { name: 'Borrar Para borrar' }).click();
  await dialog.getByRole('button', { name: 'Borrar' }).click();
  await expect(library.getByText('Subí tu primer libro')).toBeVisible();
  await library.reload();
  await expect(library.getByText('Subí tu primer libro')).toBeVisible();
});
