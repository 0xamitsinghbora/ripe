/**
 * Region of interest for the scale display, as fractions of the frame.
 *
 * Framing the display inside a fixed window is the single cheapest accuracy win
 * available: it removes the text-detection stage almost entirely and keeps the
 * recognizer away from the packaging text, tablecloth patterns and reflections
 * that surround a scale in a real kitchen.
 *
 * The overlay and the crop both read these values so the box the user sees is
 * exactly the box that gets recognized.
 */
export const SCALE_ROI = {
  /** Left edge as a fraction of frame width. */
  x: 0.1,
  /** Top edge as a fraction of frame height. */
  y: 0.38,
  /** Width as a fraction of frame width. */
  width: 0.8,
  /** Height as a fraction of frame height. */
  height: 0.16,
} as const;

export type Roi = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Converts a fractional ROI to integer pixel bounds inside an image. */
export function roiToPixels(
  roi: Roi,
  imageWidth: number,
  imageHeight: number
): { originX: number; originY: number; width: number; height: number } | null {
  if (imageWidth <= 0 || imageHeight <= 0) return null;

  const originX = Math.round(roi.x * imageWidth);
  const originY = Math.round(roi.y * imageHeight);
  const width = Math.round(roi.width * imageWidth);
  const height = Math.round(roi.height * imageHeight);

  const clampedWidth = Math.min(width, imageWidth - originX);
  const clampedHeight = Math.min(height, imageHeight - originY);

  if (clampedWidth < 1 || clampedHeight < 1) return null;

  return {
    originX: Math.max(0, originX),
    originY: Math.max(0, originY),
    width: clampedWidth,
    height: clampedHeight,
  };
}
