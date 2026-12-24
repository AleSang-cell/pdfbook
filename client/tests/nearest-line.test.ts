import { expect, test } from 'vitest';
import { findNearestLine, findNearestPart } from '../src/pdf/nearest-line';

const line = (left: number, top: number, right: number) => ({ left, top, right, bottom: top + 12 });

const first = line(50, 100, 400);
const short = line(50, 114, 120);
const next = line(50, 150, 400);
const paragraph = [first, short, next];

test('en el margen o después de un renglón corto, es el de esa altura', () => {
  expect(findNearestLine(paragraph, 10, 120)).toBe(short);
  expect(findNearestLine(paragraph, 300, 120)).toBe(short);
});

test('entre dos párrafos, es el más cercano', () => {
  expect(findNearestLine(paragraph, 60, 130)).toBe(short);
  expect(findNearestLine(paragraph, 60, 145)).toBe(next);
  expect(findNearestLine(paragraph, 60, 900)).toBe(next);
});

test('debajo del final de una columna no pasa a la otra', () => {
  const otherColumn = [line(430, 100, 800), line(430, 300, 800)];
  const lines = [...paragraph, ...otherColumn];
  expect(findNearestLine(lines, 200, 305)).toBe(next);
  expect(findNearestLine(lines, 600, 155)).toBe(otherColumn[0]);
});

test('sin texto no hay ninguno', () => {
  expect(findNearestLine([], 10, 10)).toBeUndefined();
});

test('en un renglón partido elige el fragmento más cercano', () => {
  const parts = [line(50, 100, 100), line(120, 100, 200)];
  expect(findNearestPart(parts, 105)).toBe(parts[0]);
  expect(findNearestPart(parts, 500)).toBe(parts[1]);
});
