import { DEFAULT_SETTINGS, type Book, type Settings } from '@pdfbook/shared';
import { useEffect, useState } from 'react';
import { fetchBook } from '../api/books';
import { getErrorMessage } from '../api/client';
import { fetchSettings } from '../api/settings';

type ReaderDataState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; book: Book; settings: Settings };

/** Que fallen los ajustes no impide leer. */
async function fetchSettingsOrDefault(signal: AbortSignal) {
  try {
    return await fetchSettings(signal);
  } catch (error) {
    if (!signal.aborted) console.error(error);
    return DEFAULT_SETTINGS;
  }
}

/**
 * El libro y los ajustes, juntos para que el tema no cambie al abrir. Para abrir otro libro hay que
 * volver a montar el componente.
 */
export function useReaderData(id: string) {
  const [state, setState] = useState<ReaderDataState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchBook(id, controller.signal), fetchSettingsOrDefault(controller.signal)]).then(
      ([book, settings]) => {
        if (!controller.signal.aborted) setState({ status: 'ready', book, settings });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: 'error', message: getErrorMessage(error) });
      },
    );
    return () => controller.abort();
  }, [id, attempt]);

  return {
    state,
    retry() {
      setState({ status: 'loading' });
      setAttempt((current) => current + 1);
    },
  };
}
