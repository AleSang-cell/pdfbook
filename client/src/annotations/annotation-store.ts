import type { Annotation, CreateAnnotationInput, UpdateHighlightInput } from '@pdfbook/shared';
import { ApiRequestError, getErrorMessage } from '../api/client';
import { isNotable, toCreateInput } from './notes';

const RETRY_DELAY = 10_000;

export interface AnnotationsApi {
  load: () => Promise<Annotation[]>;
  /** Devuelve la que quedó guardada, que puede tener otro `id` si ya había un marcador. */
  create: (input: CreateAnnotationInput) => Promise<Annotation>;
  /** El color y la nota de un subrayado, o el texto de una nota suelta. */
  update: (id: string, changes: UpdateHighlightInput) => Promise<Annotation>;
  remove: (id: string) => Promise<void>;
}

type UpdateChange = { type: 'update'; id: string; changes: UpdateHighlightInput };
type DeleteChange = { type: 'delete'; id: string };
/** Lo que quedó en el servidor. */
type SavedChange = { type: 'put'; annotation: Annotation } | DeleteChange;
type PendingChange =
  | { type: 'create'; annotation: Annotation; input: CreateAnnotationInput }
  | UpdateChange
  | DeleteChange;

export interface AnnotationsError {
  message: string;
  /** Es `false` si el cambio se descartó porque el servidor lo rechazó. */
  canRetry: boolean;
}

export interface AnnotationsSnapshot {
  /** Con los cambios que todavía no se guardaron. */
  annotations: readonly Annotation[];
  isLoaded: boolean;
  error: AnnotationsError | null;
}

const getChangedId = (change: PendingChange) =>
  change.type === 'create' ? change.annotation.id : change.id;

/** Trae texto que escribió la persona: no se puede descartar. */
function hasNote(change: PendingChange) {
  if (change.type === 'create') return change.input.type !== 'bookmark' && !!change.input.note;
  return change.type === 'update' && !!change.changes.note;
}

function applyChange(
  annotations: readonly Annotation[],
  change: SavedChange | PendingChange,
): readonly Annotation[] {
  if (change.type === 'delete') return annotations.filter(({ id }) => id !== change.id);
  if (change.type === 'update') {
    return annotations.map((annotation) =>
      annotation.id === change.id
        ? ({ ...annotation, ...change.changes } as Annotation)
        : annotation,
    );
  }
  const { annotation } = change;
  // Si ya estaba, conserva su lugar.
  return annotations.some(({ id }) => id === annotation.id)
    ? annotations.map((current) => (current.id === annotation.id ? annotation : current))
    : [...annotations, annotation];
}

/** Un 401 no lo es: el cambio se puede guardar al volver a entrar. */
function isRejection(error: unknown) {
  return (
    error instanceof ApiRequestError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 401
  );
}

/**
 * Las anotaciones de un libro. Los cambios se ven enseguida y se guardan de a uno, en orden. Si falla
 * la conexión, quedan en la cola y se reintentan. Si el servidor rechaza uno, se descarta, salvo que
 * se pierda el texto de una nota: ese queda apartado hasta que se reintente o se borre.
 */
export function createAnnotationStore(
  api: AnnotationsApi,
  /** Avisa cuándo empieza y cuándo deja de haber cambios sin guardar. */
  onPendingChange: (hasPending: boolean) => void = () => {},
) {
  /** Lo que tiene el servidor, hasta donde se sabe. */
  let saved: readonly Annotation[] = [];
  let pending: readonly PendingChange[] = [];
  /** Los apartados. No frenan a los demás. */
  let rejected: readonly PendingChange[] = [];
  let rejectedError: AnnotationsError | null = null;
  let isLoaded = false;
  /** Falló la última carga, aunque alguna anterior haya funcionado. */
  let needsReload = false;
  let isSaving = false;
  /** Lo que se guardó durante una carga: la respuesta puede no incluirlo. */
  let savedWhileLoading: SavedChange[] | null = null;
  let error: AnnotationsError | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let snapshot: AnnotationsSnapshot = { annotations: [], isLoaded, error };
  const listeners = new Set<() => void>();

  const hasUnsaved = () => pending.length > 0 || rejected.length > 0;

  function publish() {
    snapshot = { annotations: [...rejected, ...pending].reduce(applyChange, saved), isLoaded, error };
    for (const listener of listeners) listener();
  }

  /** Devuelve el cambio tal como quedó en el servidor. */
  async function send(change: PendingChange): Promise<SavedChange> {
    if (change.type === 'create') {
      return { type: 'put', annotation: await api.create(change.input) };
    }
    if (change.type === 'update') {
      return { type: 'put', annotation: await api.update(change.id, change.changes) };
    }
    await api.remove(change.id);
    return change;
  }

  function confirm(change: PendingChange, result: SavedChange) {
    pending = pending.slice(1);
    saved = applyChange(saved, result);
    savedWhileLoading?.push(result);
    if (change.type !== 'create' || result.type !== 'put') return;

    const { id } = change.annotation;
    const { id: savedId } = result.annotation;
    if (id === savedId) return;
    // Los cambios que siguen hablan de la que se quiso crear.
    pending = pending.map((next) =>
      next.type !== 'create' && next.id === id ? { ...next, id: savedId } : next,
    );
  }

  /** Saca de la cola el primer cambio, que el servidor rechazó, sin perder el texto de una nota. */
  function reject(reason: unknown) {
    const id = getChangedId(pending[0]!);
    const related = pending.filter((change) => getChangedId(change) === id);
    const others = pending.filter((change) => getChangedId(change) !== id);
    const current = snapshot.annotations.find((annotation) => annotation.id === id);
    const message = getErrorMessage(reason);

    if (!current || !related.some(hasNote)) {
      // Vuelve a verse lo que tiene el servidor.
      pending = pending.slice(1);
      error = { message: `No guardamos el cambio. ${message}`, canRetry: false };
      return;
    }
    const isMissing = reason instanceof ApiRequestError && reason.status === 404;
    if (pending[0]!.type === 'update' && isMissing && isNotable(current)) {
      // Se borró en otra pestaña: se vuelve a crear, con la nota.
      const input = toCreateInput(current);
      pending = [{ type: 'create', annotation: current, input }, ...others];
      return;
    }
    pending = others;
    rejected = [...rejected, ...related];
    rejectedError = { message: `No guardamos la nota. ${message}`, canRetry: true };
    error = rejectedError;
  }

  /** Devuelve a la cola los apartados que cumplan la condición, antes que lo que falta mandar. */
  function requeue(condition: (change: PendingChange) => boolean) {
    // El primero ya se está mandando.
    const sending = isSaving ? pending.slice(0, 1) : [];
    pending = [...sending, ...rejected.filter(condition), ...pending.slice(sending.length)];
    rejected = rejected.filter((change) => !condition(change));
    if (rejected.length > 0 || !rejectedError) return;
    if (error === rejectedError) error = null;
    rejectedError = null;
  }

  async function savePending() {
    clearTimeout(timer);
    if (isSaving) return;
    isSaving = true;
    let change;
    while ((change = pending[0])) {
      try {
        confirm(change, await send(change));
        if (error?.canRetry && !needsReload) error = rejectedError;
      } catch (reason) {
        if (!isRejection(reason)) {
          error = { message: `No guardamos el cambio. ${getErrorMessage(reason)}`, canRetry: true };
          timer = setTimeout(() => void savePending(), RETRY_DELAY);
          break;
        }
        reject(reason);
      }
      publish();
    }
    isSaving = false;
    publish();
    if (!hasUnsaved()) onPendingChange(false);
  }

  function change(next: PendingChange) {
    const hadUnsaved = hasUnsaved();
    const id = getChangedId(next);
    // Al borrarla, lo apartado ya no importa. Si no, va antes que el cambio nuevo.
    if (next.type === 'delete') {
      rejected = rejected.filter((change) => getChangedId(change) !== id);
    }
    requeue((change) => getChangedId(change) === id);
    const hadPending = pending.length > 0;
    pending = [...pending, next];
    if (!hadUnsaved) onPendingChange(true);
    publish();
    // Después de un error se espera al reintento.
    if (!error?.canRetry || !hadPending) void savePending();
  }

  async function load() {
    if (savedWhileLoading) return;
    savedWhileLoading = [];
    try {
      const loaded = await api.load();
      saved = savedWhileLoading.reduce<readonly Annotation[]>(applyChange, loaded);
      isLoaded = true;
      needsReload = false;
    } catch (reason) {
      needsReload = true;
      error = {
        message: `No pudimos cargar tus anotaciones. ${getErrorMessage(reason)}`,
        canRetry: true,
      };
    }
    savedWhileLoading = null;
    publish();
  }

  return {
    load,
    create(input: CreateAnnotationInput) {
      const now = new Date().toISOString();
      const annotation = { ...input, createdAt: now, updatedAt: now } as Annotation;
      change({ type: 'create', annotation, input });
      return annotation;
    },
    /** El color y la nota de un subrayado, o el texto de una nota suelta. */
    update: (id: string, changes: UpdateHighlightInput) => change({ type: 'update', id, changes }),
    remove: (id: string) => change({ type: 'delete', id }),
    /** Oculta el error y vuelve a intentar lo que haya quedado sin hacer. */
    retry() {
      requeue(() => true);
      error = null;
      publish();
      if (needsReload) void load();
      if (pending.length > 0) void savePending();
    },
    /** Si se cierra la pestaña ahora, se pierde algún cambio. El primero ya se está mandando. */
    isAtRisk: () =>
      rejected.length > 0 || pending.length > 1 || (pending.length > 0 && !isSaving),
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type AnnotationStore = ReturnType<typeof createAnnotationStore>;
