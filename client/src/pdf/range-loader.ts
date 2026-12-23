import { ApiRequestError } from '../api/client';

const RETRY_DELAYS = [1000, 3000];

interface RangeLoaderOptions {
  /** Pide desde el byte `begin` hasta `end`, sin incluirlo. */
  loadRange: (begin: number, end: number, signal: AbortSignal) => Promise<ArrayBuffer>;
  onRange: (begin: number, chunk: ArrayBuffer) => void;
  /** Una parte no se pudo pedir ni reintentando. Queda pendiente hasta llamar a `retry`. */
  onError: (error: unknown) => void;
}

/** Un 4xx, por ejemplo porque se borró el libro, va a fallar igual la próxima vez. */
function canRecover(error: unknown) {
  return !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500);
}

/** PDF.js no contempla que una parte falle: se quedaría esperándola. Por eso se reintenta acá. */
export function createRangeLoader({ loadRange, onRange, onError }: RangeLoaderOptions) {
  const controller = new AbortController();
  const { signal } = controller;
  let failedRanges: [begin: number, end: number][] = [];

  async function request(begin: number, end: number) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        const chunk = await loadRange(begin, end, signal);
        if (!signal.aborted) onRange(begin, chunk);
        return;
      } catch (error) {
        if (signal.aborted) return;
        const delay = RETRY_DELAYS[attempt];
        if (delay === undefined || !canRecover(error)) {
          failedRanges.push([begin, end]);
          onError(error);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (signal.aborted) return;
      }
    }
  }

  return {
    request,
    /** Vuelve a pedir las partes que fallaron. */
    retry() {
      const ranges = failedRanges;
      failedRanges = [];
      for (const [begin, end] of ranges) void request(begin, end);
    },
    abort: () => controller.abort(),
  };
}
