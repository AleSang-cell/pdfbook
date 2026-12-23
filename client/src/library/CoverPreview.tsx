import { useEffect, useRef } from 'react';

/** Portada recién generada, antes de subirla. */
export function CoverPreview({ cover }: { cover: Blob }) {
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(cover);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [cover]);

  // El título está al lado, así que la portada es decorativa.
  return <img ref={ref} className="cover-preview" alt="" />;
}
