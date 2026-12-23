import { describe, expect, test } from 'vitest';
import { findMatches, foldQuery, foldText, getOriginalRange } from '../src/pdf/fold-text';
import { getTopAt, joinTextItems } from '../src/pdf/page-text';

/** Los tramos del texto original que se resaltarían. */
function search(original: string, query: string) {
  const folded = foldText(original);
  const foldedQuery = foldQuery(query);
  return findMatches(folded, foldedQuery).map((at) => {
    const { start, end } = getOriginalRange(folded, at, foldedQuery.length);
    return original.slice(start, end);
  });
}

describe('búsqueda en el texto', () => {
  test.each([
    ['mayúsculas y tildes', 'La Extensión, la EXTENSION', 'extensión', ['Extensión', 'EXTENSION']],
    ['tildes separadas de la letra', 'extensio\u0301n.', 'extension', ['extensio\u0301n']],
    ['espacios y renglones', 'el  mal\nque aqueja', ' mal que ', ['mal\nque']],
    ['palabras cortadas', 'la exten-\nsión', 'extension', ['exten-\nsión']],
    ['guion de corte invisible', 'exten\u00adsión', 'extension', ['exten\u00adsión']],
    ['ligaduras', 'la ﬁn del ﬂujo', 'fin', ['ﬁn']],
    ['media ligadura', 'ﬁn', 'f', ['ﬁ']],
    ['caracteres de dos unidades', '𝒜 y b', 'y', ['y']],
    ['sin superponerse', 'aaaa', 'aa', ['aa', 'aa']],
  ])('%s', (_name, original, query, expected) => {
    expect(search(original, query)).toEqual(expected);
  });

  test('la ñ es una letra distinta de la n', () => {
    expect(search('El año', 'ano')).toEqual([]);
    expect(search('El an\u0303o', 'AÑO')).toEqual(['an\u0303o']);
  });

  test('conserva los guiones que no cortan una palabra', () => {
    expect(search('físico-químico', 'físico-químico')).toEqual(['físico-químico']);
    expect(search('1810-\n1820', '1810- 1820')).toEqual(['1810-\n1820']);
  });

  test('una búsqueda vacía no encuentra nada', () => {
    expect(search('algo', '  ')).toEqual([]);
  });
});

test('une los fragmentos de la página y recuerda su altura', () => {
  const page = joinTextItems(
    [
      { str: 'ex', hasEOL: false, top: 0.1 },
      { str: 'tensión', hasEOL: true, top: 0.1 },
      { str: '', hasEOL: true, top: 0.2 },
      { str: 'final', hasEOL: false, top: 0.3 },
    ],
    ({ top }) => top,
  );

  expect(page.text).toBe('extensión\n\nfinal');
  expect(search(page.text, 'extension')).toEqual(['extensión']);
  expect(getTopAt(page, 5)).toBe(0.1);
  expect(getTopAt(page, 12)).toBe(0.3);
});
