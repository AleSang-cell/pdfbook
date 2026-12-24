import { expect, test } from 'vitest';
import { cleanSelectedText, groupLines, toPageRects } from '../src/pdf/selected-text';

const box = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});

test('une los renglones y las palabras cortadas, y conserva mayúsculas y tildes', () => {
  expect(cleanSelectedText(' La exten-\nsión de la\nPampa,  sin\u00ad\nfin ')).toBe(
    'La extensión de la Pampa, sinfin',
  );
  expect(cleanSelectedText('1840-\n1850 y franco-argentina')).toBe('1840- 1850 y franco-argentina');
});

test('junta los fragmentos de un renglón y separa los renglones', () => {
  expect(
    groupLines([
      box(10, 100, 50, 112),
      box(53, 100, 90, 112),
      // Una llamada al pie, más chica y más arriba.
      box(90, 98, 94, 105),
      box(10, 114, 60, 126),
    ]),
  ).toMatchObject([box(10, 98, 94, 112), box(10, 114, 60, 126)]);
});

test('acepta los rectángulos del navegador, que tienen sus campos en el prototipo', () => {
  const line = box(10, 100, 50, 112);

  expect(groupLines([Object.create(line) as typeof line])).toMatchObject([line]);
});

test('no une columnas que están a la misma altura', () => {
  const columns = [box(10, 100, 200, 112), box(230, 100, 400, 112)];

  expect(groupLines(columns)).toMatchObject(columns);
});

test('pasa a porcentajes de la página, recorta lo que sobresale y descarta lo de afuera', () => {
  const page = box(100, 50, 600, 1050);

  expect(
    toPageRects(
      [box(150, 150, 350, 170), box(550, 200, 700, 220), box(700, 200, 800, 220)],
      page,
    ),
  ).toEqual([
    { x: 10, y: 10, width: 40, height: 2 },
    { x: 90, y: 15, width: 10, height: 2 },
  ]);
});
