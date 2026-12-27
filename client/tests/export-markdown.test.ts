import type { Annotation } from '@pdfbook/shared';
import { expect, test } from 'vitest';
import { getExportFileName, toMarkdown } from '../src/annotations/export-markdown';

const book = { title: 'Rayuela', author: 'Julio Cortázar' };
const highlight = (page: number, text: string, note: string | null = null) =>
  ({ type: 'highlight', page, color: 'doubt', text, note }) as Annotation;
const pageNote = (page: number, note: string) => ({ type: 'page_note', page, note }) as Annotation;

test('agrupa las anotaciones por página, con lo subrayado como cita', () => {
  const markdown = toMarkdown(book, [
    highlight(1, 'Sin nota'),
    { type: 'bookmark', page: 12 } as Annotation,
    pageNote(12, 'Releer'),
    highlight(12, 'Con nota', '¿Por qué?'),
  ]);
  expect(markdown).toBe(`# Rayuela

Julio Cortázar

## Página 1

**Duda**

> Sin nota

## Página 12

**Marcador**

**Nota de la página**

Releer

**Duda**

> Con nota

¿Por qué?
`);
});

test('sin autor, omite el renglón', () => {
  expect(toMarkdown({ title: 'Rayuela', author: null }, [])).toBe('# Rayuela\n');
});

test.each([
  ['a * b_c [d] <e> #f `g` \\h', 'a \\* b\\_c \\[d\\] \\<e\\> \\#f \\`g\\` \\\\h'],
  ['1. Primero', '1\\. Primero'],
  ['- Diálogo', '\\- Diálogo'],
  ['Vale 3.5 - 2 (aprox.)', 'Vale 3.5 - 2 (aprox.)'],
  ['Tom & Jerry &amp; más', 'Tom & Jerry \\&amp; más'],
  ['dos\nrenglones', 'dos renglones'],
])('lo subrayado es texto literal: %j', (text, expected) => {
  expect(toMarkdown(book, [highlight(1, text)])).toContain(`\n> ${expected}\n`);
});

test('escapa el título y el autor', () => {
  expect(toMarkdown({ title: 'C# *ya*', author: '_X_' }, [])).toBe('# C\\# \\*ya\\*\n\n\\_X\\_\n');
});

test('las notas conservan su Markdown y sus renglones', () => {
  const markdown = toMarkdown(book, [pageNote(1, '**Uno**\ndos\n\n- tres')]);
  expect(markdown).toContain('\n\n**Uno**  \ndos\n\n- tres\n');
});

test.each([
  ['Rayuela', 'Rayuela.md'],
  ['¿Qué es? Parte 1/2: "Intro"', '¿Qué es Parte 1 2 Intro.md'],
  ['..oculto. ', 'oculto.md'],
  ['???', 'anotaciones.md'],
  ['a'.repeat(300), `${'a'.repeat(80)}.md`],
])('el archivo lleva el título del libro: %j', (title, expected) => {
  expect(getExportFileName(title)).toBe(expected);
});
