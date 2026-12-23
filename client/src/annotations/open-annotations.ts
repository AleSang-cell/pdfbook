import {
  createAnnotation,
  deleteAnnotation,
  fetchAnnotations,
  updateAnnotation,
} from '../api/annotations';
import { createAnnotationStore, type AnnotationStore } from './annotation-store';

/** Los libros con cambios sin guardar. Siguen acá al cerrar el lector, hasta que se guarden. */
const unsaved = new Map<string, AnnotationStore>();

function warnBeforeLeaving(event: BeforeUnloadEvent) {
  if ([...unsaved.values()].some((store) => store.isAtRisk())) event.preventDefault();
}

export function openAnnotations(bookId: string) {
  const current = unsaved.get(bookId);
  if (current) return current;

  const store: AnnotationStore = createAnnotationStore(
    {
      load: () => fetchAnnotations(bookId),
      create: (input) => createAnnotation(bookId, input),
      update: updateAnnotation,
      remove: deleteAnnotation,
    },
    (hasPending) => {
      if (hasPending) unsaved.set(bookId, store);
      else unsaved.delete(bookId);
      // Solo mientras hace falta: con este aviso, algunos navegadores tardan más en volver atrás.
      if (unsaved.size > 0) window.addEventListener('beforeunload', warnBeforeLeaving);
      else window.removeEventListener('beforeunload', warnBeforeLeaving);
    },
  );
  return store;
}
