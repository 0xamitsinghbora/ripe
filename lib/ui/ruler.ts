export const RULER_STEP = 10;
export const RULER_LABEL_WIDTH = 60;
/** Half the label box width; prevents any character clipping near viewport edges. */
export const RULER_LABEL_HALF = RULER_LABEL_WIDTH / 2;
/** Distance over which a major tick label fades out before reaching the safe edge. */
export const RULER_LABEL_FADE = 12;

/**
 * Opacity for a major ruler tick label given its distance from `min` in px,
 * current scroll offset, and ruler viewport width.
 *
 * Keeps ticks edge-to-edge while ensuring labels never clip at the left/right edges.
 */
export function rulerLabelOpacity(
  tickOffsetPx: number,
  scrollX: number,
  viewportWidth: number,
  labelHalfWidth: number = RULER_LABEL_HALF,
  fadeDistance: number = RULER_LABEL_FADE,
): number {
  "worklet";
  if (viewportWidth <= 0) return 0;
  const centerInViewport = viewportWidth / 2 + tickOffsetPx - scrollX;
  const edgeDistance = Math.min(centerInViewport, viewportWidth - centerInViewport);
  const raw = (edgeDistance - labelHalfWidth) / fadeDistance;
  if (raw <= 0) return 0;
  if (raw >= 1) return 1;
  return raw;
}
