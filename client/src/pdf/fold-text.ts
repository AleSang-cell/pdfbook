/** Texto preparado para comparar, con el lugar que ocupa cada carácter en el original. */
export interface FoldedText {
  text: string;
  starts: Uint32Array;
  originalLength: number;
}

const WHITESPACE = /\s/;
const LETTER = /\p{L}/u;
const MARK = /\p{M}/u;
const HYPHENS = new Set(['-', '\u2010']);
const SOFT_HYPHEN = '\u00ad';
const TILDE = '\u0303';

/**
 * Ignora mayúsculas, tildes y ligaduras, junta los espacios y une las palabras cortadas al final de
 * un renglón. La ñ no es una n con adorno: «año» y «ano» son palabras distintas.
 */
export function foldText(original: string): FoldedText {
  const characters: string[] = [];
  const starts: number[] = [];

  let position = 0;
  while (position < original.length) {
    const character = String.fromCodePoint(original.codePointAt(position)!);
    const start = position;
    position += character.length;

    if (character === SOFT_HYPHEN) {
      if (original[position] === '\n') position += 1;
      continue;
    }
    if (
      HYPHENS.has(character) &&
      original[position] === '\n' &&
      LETTER.test(original[position + 1] ?? '') &&
      LETTER.test(characters.at(-1) ?? '')
    ) {
      position += 1;
      continue;
    }
    if (WHITESPACE.test(character)) {
      if (characters.length > 0 && characters.at(-1) !== ' ') {
        characters.push(' ');
        starts.push(start);
      }
      continue;
    }

    for (const part of character.normalize('NFKD').toLowerCase()) {
      if (part === TILDE && characters.at(-1) === 'n') {
        characters[characters.length - 1] = 'ñ';
      } else if (!MARK.test(part)) {
        // De a una unidad, para que haya un inicio por cada posición de `text`.
        for (const unit of part.split('')) {
          characters.push(unit);
          starts.push(start);
        }
      }
    }
  }

  return {
    text: characters.join(''),
    starts: Uint32Array.from(starts),
    originalLength: original.length,
  };
}

/** Dónde empieza cada coincidencia, en posiciones de `text`. `query` ya tiene que estar preparada. */
export function findMatches({ text }: FoldedText, query: string) {
  const matches: number[] = [];
  if (query === '') return matches;
  for (let at = text.indexOf(query); at !== -1; at = text.indexOf(query, at + query.length)) {
    matches.push(at);
  }
  return matches;
}

export function foldQuery(query: string) {
  return foldText(query).text.trim();
}

/** El tramo del texto original que corresponde a una coincidencia. */
export function getOriginalRange({ starts, originalLength }: FoldedText, at: number, length: number) {
  const start = starts[at]!;
  const end = starts[at + length] ?? originalLength;
  // Una ligadura es un solo carácter: si la coincidencia termina a la mitad, se la toma entera.
  return { start, end: Math.max(end, starts[at + length - 1]! + 1) };
}
