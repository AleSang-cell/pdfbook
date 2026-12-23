/** Dónde empieza cada coincidencia, por página. Las páginas sin coincidencias no están. */
export type SearchResults = ReadonlyMap<number, readonly number[]>;

export interface Match {
  page: number;
  /** Orden dentro de la página, desde 0. */
  index: number;
}

export function countMatches(results: SearchResults) {
  let total = 0;
  for (const matches of results.values()) total += matches.length;
  return total;
}

/** Qué número de resultado es, desde 1 y en el orden del libro. */
export function getMatchNumber(results: SearchResults, { page, index }: Match) {
  let previous = 0;
  for (const [otherPage, matches] of results) if (otherPage < page) previous += matches.length;
  return previous + index + 1;
}

/** El resultado siguiente (1) o el anterior (-1). Después del último vuelve al primero. */
export function stepMatch(results: SearchResults, { page, index }: Match, step: 1 | -1): Match {
  if (results.get(page)?.[index + step] !== undefined) return { page, index: index + step };

  const pages = [...results.keys()].sort((a, b) => a - b);
  const next = pages.at((pages.indexOf(page) + step) % pages.length) ?? page;
  return { page: next, index: step === 1 ? 0 : results.get(next)!.length - 1 };
}

interface SearchBookOptions {
  pageCount: number;
  /** Se empieza por acá y se da la vuelta, así lo más cercano aparece primero. */
  startPage: number;
  findInPage: (page: number) => Promise<readonly number[]>;
  signal: AbortSignal;
  /** Al encontrar el primero, cada tanto y al terminar. */
  onProgress: (results: SearchResults, isDone: boolean) => void;
}

const PROGRESS_INTERVAL = 200;

export async function searchBook({
  pageCount,
  startPage,
  findInPage,
  signal,
  onProgress,
}: SearchBookOptions) {
  const results = new Map<number, readonly number[]>();
  let lastProgress = -Infinity;

  for (let step = 0; step < pageCount; step += 1) {
    const page = ((startPage - 1 + step) % pageCount) + 1;
    const matches = await findInPage(page);
    if (signal.aborted) return;
    if (matches.length > 0) results.set(page, matches);

    if (results.size > 0 && Date.now() - lastProgress >= PROGRESS_INTERVAL) {
      lastProgress = Date.now();
      onProgress(new Map(results), false);
    }
  }
  onProgress(results, true);
}
