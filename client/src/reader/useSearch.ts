import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { PageTarget } from '../pdf/destination';
import { findMatches, foldQuery, foldText, getOriginalRange, type FoldedText } from '../pdf/fold-text';
import { getTopAt, type PageText } from '../pdf/page-text';
import type { OpenDocument } from '../pdf/PdfDocument';
import {
  countMatches,
  getMatchNumber,
  searchBook,
  stepMatch,
  type Match,
  type SearchResults,
} from './search-results';

/** Para no buscar con cada tecla. */
const TYPING_DELAY = 200;
const NO_RESULTS: SearchResults = new Map();

interface SearchState {
  /** La búsqueda a la que corresponden los resultados. */
  query: string;
  results: SearchResults;
  active: Match | null;
  isDone: boolean;
  /** Se sabe recién al terminar: hasta entonces es `true`. */
  hasText: boolean;
}

interface UseSearchOptions {
  document: OpenDocument | null;
  /** Lo que se escribió, o vacío si la búsqueda está cerrada. */
  text: string;
  currentPage: number;
  /** Muestra el resultado elegido. */
  onReveal: (target: PageTarget) => void;
}

export function useSearch({ document, text, currentPage, onReveal }: UseSearchOptions) {
  const query = foldQuery(text);
  const [state, setState] = useState<SearchState>({
    query: '',
    results: NO_RESULTS,
    active: null,
    isDone: true,
    hasText: true,
  });
  const pages = useRef(new Map<number, { source: PageText; folded: FoldedText }>());

  const loadPage = useCallback(
    async (page: number) => {
      const cached = pages.current.get(page);
      if (cached) return cached;
      const source = (await document?.loadPageText(page)) ?? { text: '', fragments: [] };
      const loaded = { source, folded: foldText(source.text) };
      pages.current.set(page, loaded);
      return loaded;
    },
    [document],
  );

  function reveal({ page, index }: Match, results: SearchResults) {
    const loaded = pages.current.get(page);
    const at = results.get(page)?.[index];
    if (!loaded || at === undefined) return;
    const { start } = getOriginalRange(loaded.folded, at, 1);
    onReveal({ page, offset: getTopAt(loaded.source, start) });
  }

  const getStartPage = useEffectEvent(() => currentPage);
  const handleProgress = useEffectEvent(
    (searched: string, results: SearchResults, isDone: boolean) => {
      const isSameSearch = state.query === searched;
      let active = isSameSearch ? state.active : null;
      if (!active) {
        const [firstPage] = results.keys();
        if (firstPage !== undefined) {
          active = { page: firstPage, index: 0 };
          reveal(active, results);
        }
      }
      const hasText =
        !isDone || [...pages.current.values()].some(({ folded }) => folded.text !== '');
      setState({ query: searched, results, active, isDone, hasText });
    },
  );

  useEffect(() => {
    if (!document || query === '') return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchBook({
        pageCount: document.pageCount,
        startPage: getStartPage(),
        findInPage: async (page) => findMatches((await loadPage(page)).folded, query),
        signal: controller.signal,
        onProgress: (results, isDone) => handleProgress(query, results, isDone),
      });
    }, TYPING_DELAY);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [document, query, loadPage]);

  // Los resultados de otra búsqueda no sirven.
  const isCurrent = state.query === query;
  const results = isCurrent ? state.results : NO_RESULTS;
  const active = isCurrent ? state.active : null;

  return {
    query,
    active,
    total: countMatches(results),
    activeNumber: active && getMatchNumber(results, active),
    isSearching: query !== '' && !(isCurrent && state.isDone),
    hasText: state.hasText,
    step(direction: 1 | -1) {
      if (!active) return;
      const next = stepMatch(results, active, direction);
      setState({ ...state, active: next });
      reveal(next, results);
    },
  };
}
