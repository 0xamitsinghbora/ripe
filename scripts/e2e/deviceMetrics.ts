/**
 * Device metrics the audit needs to interpret UI-tree bounds: Android reports
 * physical pixels, so checks in dp need the display density.
 */

/** Android's baseline density: 1dp == 1px at 160 dpi. */
const ANDROID_BASELINE_DPI = 160;

/**
 * Parse `adb shell wm density` output into a pixels-per-dp ratio.
 * Prefers "Override density" (set by tests or the user) over "Physical density".
 */
export function parseWmDensity(output: string): number | null {
  const override = /Override density:\s*(\d+)/i.exec(output);
  const physical = /Physical density:\s*(\d+)/i.exec(output);
  const dpi = Number((override ?? physical)?.[1]);
  if (!Number.isFinite(dpi) || dpi <= 0) return null;
  return dpi / ANDROID_BASELINE_DPI;
}

/** Platform touch-target minimum: 48dp on Android, 44pt on iOS. */
export function defaultMinTouchSize(platform: "android" | "ios"): number {
  return platform === "ios" ? 44 : 48;
}
