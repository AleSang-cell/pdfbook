import { expect, test } from 'vitest';
import { getNotePosition, placeMarginNotes } from '../src/annotations/note-position';

const view = { left: 0, top: 1052, right: 1000, bottom: 1900 };
const size = { width: 300, height: 120 };
const line = (top: number, left = 200) => ({ left, top, right: left + 300, bottom: top + 20 });
const place = (first: number, last: number, pageRight = 900) =>
  getNotePosition({ first: line(first), last: line(last), view, pageRight, ...size });

test('la nota se abre al lado de la página si hay lugar', () => {
  expect(place(1300, 1400, 600)).toEqual({ left: 620, top: 1300 });
});

test('si no entra al lado, va abajo del texto, y si tampoco, arriba', () => {
  expect(place(1300, 1400)).toEqual({ left: 200, top: 1430 });
  expect(place(1800, 1850)).toEqual({ left: 200, top: 1670 });
});

test('la nota queda en la pantalla aunque el texto no esté a la vista', () => {
  expect(place(500, 520).top).toBe(1060);
  expect(place(2500, 2520, 600).top).toBe(1772);
});

const placeAll = (tops: number[], { pageRight = 900, viewWidth = 1300 } = {}) =>
  placeMarginNotes(
    tops.map((top) => ({ top, pageRight })),
    { viewWidth, bottom: 2000 },
  );

test('en el margen se ven hasta 4 renglones, sin pisar la nota siguiente', () => {
  expect(placeAll([100, 170, 600])).toEqual([
    { left: 920, top: 100, text: { width: 190, lines: 2 } },
    { left: 920, top: 170, text: { width: 190, lines: 4 } },
    { left: 920, top: 600, text: { width: 190, lines: 4 } },
  ]);
});

test('si se amontonan, van íconos uno abajo del otro', () => {
  expect(placeAll([100, 100, 105]).map(({ top, text }) => [top, text?.lines])).toEqual([
    [100, undefined],
    [128, undefined],
    [156, 4],
  ]);
});

test('si el margen es angosto, van íconos dentro de la pantalla', () => {
  expect(placeAll([100], { viewWidth: 948 })).toEqual([{ left: 920, top: 100, text: null }]);
  expect(placeAll([100], { viewWidth: 924 })).toEqual([{ left: 900, top: 100, text: null }]);
});
