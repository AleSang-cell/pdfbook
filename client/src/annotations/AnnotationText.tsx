import type { Annotation } from '@pdfbook/shared';

/** Lo subrayado y la nota. Un marcador no tiene texto. */
export function AnnotationText({ annotation }: { annotation: Annotation }) {
  if (annotation.type === 'bookmark') return null;
  return (
    <>
      {annotation.type === 'highlight' && (
        <span className="annotation-text">
          <mark data-color={annotation.color}>{annotation.text}</mark>
        </span>
      )}
      {annotation.note && <span className="annotation-text">{annotation.note}</span>}
    </>
  );
}
