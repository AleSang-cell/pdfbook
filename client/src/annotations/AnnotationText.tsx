import type { Annotation } from '@pdfbook/shared';

interface AnnotationTextProps {
  annotation: Annotation;
  /** La nota se ve en su editor. */
  isEditing?: boolean;
}

/** Lo subrayado y la nota. Un marcador no tiene texto. */
export function AnnotationText({ annotation, isEditing = false }: AnnotationTextProps) {
  if (annotation.type === 'bookmark') return null;
  return (
    <>
      {annotation.type === 'highlight' && (
        <span className="annotation-text">
          <mark data-color={annotation.color}>{annotation.text}</mark>
        </span>
      )}
      {annotation.note && !isEditing && <span className="annotation-text">{annotation.note}</span>}
    </>
  );
}
