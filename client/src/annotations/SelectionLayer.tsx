import type { Rect } from '@pdfbook/shared';
import { memo, useEffect, useRef, useState } from 'react';
import { readSelection } from '../pdf/read-selection';

const NONE: Rect[] = [];

/**
 * Lo seleccionado en una página. El navegador lo pinta de a fragmentos, cada uno con su alto: con
 * negritas o letras de otro tamaño, el renglón queda escalonado.
 */
export const SelectionLayer = memo(function SelectionLayer() {
  const layer = useRef<HTMLDivElement>(null);
  const [rects, setRects] = useState(NONE);

  useEffect(() => {
    let frame = 0;
    function update() {
      const page = layer.current?.parentElement;
      setRects((page && readSelection(page)[0]?.rects) ?? NONE);
    }
    // Al arrastrar cambia más seguido de lo que se dibuja.
    function updateLater() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    document.addEventListener('selectionchange', updateLater);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('selectionchange', updateLater);
    };
  }, []);

  return (
    <div ref={layer} className="selection-layer">
      {rects.map(({ x, y, width, height }, index) => (
        <div
          key={index}
          style={{ left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` }}
        />
      ))}
    </div>
  );
});
