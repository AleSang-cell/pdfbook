import { memo } from 'react';
import type { Highlight } from './highlights';

/** Va entre la página dibujada y su texto. No recibe clics: los detecta `PageScroller`. */
export const HighlightLayer = memo(function HighlightLayer({
  highlights,
}: {
  highlights: readonly Highlight[] | undefined;
}) {
  if (!highlights) return null;
  return (
    <div className="highlight-layer">
      {highlights.map(({ id, color, rects }) =>
        rects.map(({ x, y, width, height }, index) => (
          <div
            key={`${id}-${index}`}
            className="highlight"
            data-color={color}
            style={{ left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` }}
          />
        )),
      )}
    </div>
  );
});
