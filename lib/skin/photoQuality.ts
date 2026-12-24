export type LocalPhotoQualityStatus = "ok" | "dark" | "overexposed" | "blurry";

export type LocalPhotoQualityResult = {
  status: LocalPhotoQualityStatus;
  /** Mean Rec. 709 luminance in [0, 255]. */
  meanLuminance: number;
  /** Variance of the 4-neighbor discrete Laplacian (focus/sharpness proxy). */
  sharpness: number;
  hint?: string;
};

export const PHOTO_DARK_THRESHOLD = 48;
export const PHOTO_OVEREXPOSED_THRESHOLD = 228;
export const PHOTO_BLUR_THRESHOLD = 140;

export const QUALITY_GATE_HINTS: Record<Exclude<LocalPhotoQualityStatus, "ok">, string> = {
  dark: "Too dark — face a window or move to brighter, even light.",
  overexposed: "Too bright — step slightly back from direct light or glare.",
  blurry: "Image looks soft — hold steady and tap to focus before retaking.",
};

/**
 * Pure pixel-level brightness and sharpness check for a downsampled RGBA frame.
 * Never throws or falsely rejects undersized/malformed buffers.
 */
export function assessImagePixelsQuality(
  pixels: Uint8Array | Float32Array,
  width: number,
  height: number,
): LocalPhotoQualityResult {
  const expected = width * height * 4;
  if (width < 4 || height < 4 || pixels.length < expected) {
    return { status: "ok", meanLuminance: 128, sharpness: 1000 };
  }

  const count = width * height;
  const luma = new Float32Array(count);
  const scale = pixels instanceof Float32Array ? 255 : 1;
  let sumLuma = 0;

  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    const r = (pixels[idx] ?? 0) * scale;
    const g = (pixels[idx + 1] ?? 0) * scale;
    const b = (pixels[idx + 2] ?? 0) * scale;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    luma[i] = y;
    sumLuma += y;
  }

  const meanLuminance = sumLuma / count;

  // 4-neighbor discrete Laplacian variance on interior pixels.
  let lapSum = 0;
  let lapSumSq = 0;
  let interiorCount = 0;
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      const lap =
        (luma[i - 1] ?? 0) +
        (luma[i + 1] ?? 0) +
        (luma[i - width] ?? 0) +
        (luma[i + width] ?? 0) -
        4 * (luma[i] ?? 0);
      lapSum += lap;
      lapSumSq += lap * lap;
      interiorCount++;
    }
  }
  const meanLap = interiorCount > 0 ? lapSum / interiorCount : 0;
  const sharpness =
    interiorCount > 0 ? Math.max(0, lapSumSq / interiorCount - meanLap * meanLap) : 1000;

  if (meanLuminance < PHOTO_DARK_THRESHOLD) {
    return {
      status: "dark",
      meanLuminance,
      sharpness,
      hint: QUALITY_GATE_HINTS.dark,
    };
  }
  if (meanLuminance > PHOTO_OVEREXPOSED_THRESHOLD) {
    return {
      status: "overexposed",
      meanLuminance,
      sharpness,
      hint: QUALITY_GATE_HINTS.overexposed,
    };
  }
  if (sharpness < PHOTO_BLUR_THRESHOLD) {
    return {
      status: "blurry",
      meanLuminance,
      sharpness,
      hint: QUALITY_GATE_HINTS.blurry,
    };
  }
  return { status: "ok", meanLuminance, sharpness };
}
