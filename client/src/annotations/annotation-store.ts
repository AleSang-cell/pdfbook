import type { Annotation, CreateAnnotationInput, UpdateHighlightInput } from '@pdfbook/shared';
import { ApiRequestError, getErrorMessage } from '../api/client';

const RETRY_DELAY = 10_000;

export interface AnnotationsApi {
  load: () => Promise<Annotation[]>;
  /** Devuelve la que quedó guardada, que puede tener otro `id` si ya había un marcador. */
  create: (input: CreateAnnotationInput) => Promise<Annotation>;
  /** Solo para subrayados. */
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
  /** Es `false` si el servidor rechazó el cambio: volver a mandarlo daría lo mismo. */
  canRetry: boolean;
}

export interface AnnotationsSnapshot {
  /** Con los cambios que todavía no se guardaron. */
  annotations: readonly Annotation[];
  isLoaded: boolean;
  error: AnnotationsError | null;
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
 * la conexión, quedan en la cola y se reintentan.
 */
export function createAnnotationStore(
  api: AnnotationsApi,
  /** Avisa cuándo empieza y cuándo deja de haber cambios sin guardar. */
  onPendingChange: (hasPending: boolean) => void = () => {},
) {
  /** Lo que tiene el servidor, hasta donde se sabe. */
  let saved: readonly Annotation[] = [];
  let pending: readonly PendingChange[] = [];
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

  function publish() {
    snapshot = { annotations: pending.reduce(applyChange, saved), isLoaded, error };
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

  async function savePending() {
    clearTimeout(timer);
    if (isSaving) return;
    isSaving = true;
    let change;
    while ((change = pending[0])) {
      try {
        confirm(change, await send(change));
        if (error?.canRetry && !needsReload) error = null;
      } catch (reason) {
        const canRetry = !isRejection(reason);
        error = { message: `No guardamos el cambio. ${getErrorMessage(reason)}`, canRetry };
        if (canRetry) {
          timer = setTimeout(() => void savePending(), RETRY_DELAY);
          break;
        }
        // Se descarta: vuelve a verse lo que tiene el servidor.
        pending = pending.slice(1);
      }
      publish();
    }
    isSaving = false;
    publish();
    if (pending.length === 0) onPendingChange(false);
  }

  function change(next: PendingChange) {
    const hadPending = pending.length > 0;
    pending = [...pending, next];
    if (!hadPending) onPendingChange(true);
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
    },
    /** Solo para subrayados. */
    update: (id: string, changes: UpdateHighlightInput) => change({ type: 'update', id, changes }),
    remove: (id: string) => change({ type: 'delete', id }),
    /** Oculta el error y vuelve a intentar lo que haya quedado sin hacer. */
    retry() {
      error = null;
      publish();
      if (needsReload) void load();
      if (pending.length > 0) void savePending();
    },
    /** Si se cierra la pestaña ahora, se pierde algún cambio. El primero ya se está mandando. */
    isAtRisk: () => pending.length > 1 || (pending.length > 0 && !isSaving),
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
