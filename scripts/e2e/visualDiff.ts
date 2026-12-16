import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

/**
 * Deterministic screenshot comparison against approved baselines
 * (.maestro/baselines/<device>/<screen>.png). Unlike the Gemini check it
 * gives the same answer every run, so it can gate merges once the
 * baselines are stable.
 */

export type VisualDiffStatus = "same" | "changed" | "new" | "size-changed";

export type VisualDiffResult = {
  device: string;
  screen: string;
  status: VisualDiffStatus;
  /** Share of pixels that differ, 0..1 (only for same/changed). */
  ratio?: number;
  /** Where the highlighted diff image was written, if any. */
  diffPath?: string;
};

/** More than this share of differing pixels counts as a change (0.5%). */
export const DEFAULT_MAX_DIFF_RATIO = 0.005;

/**
 * Compares two PNGs. `threshold` is pixelmatch's per-pixel colour tolerance;
 * anti-aliasing differences are ignored. Returns the diff image too.
 */
export function comparePngs(
  baseline: Buffer,
  actual: Buffer,
  options: { threshold?: number } = {},
): { sizeMatches: boolean; ratio: number; diffPng?: Buffer } {
  const a = PNG.sync.read(baseline);
  const b = PNG.sync.read(actual);
  if (a.width !== b.width || a.height !== b.height) return { sizeMatches: false, ratio: 1 };
  const diff = new PNG({ width: a.width, height: a.height });
  const differing = pixelmatch(a.data, b.data, diff.data, a.width, a.height, {
    threshold: options.threshold ?? 0.1,
  });
  return { sizeMatches: true, ratio: differing / (a.width * a.height), diffPng: PNG.sync.write(diff) };
}

export function classifyDiff(
  comparison: { sizeMatches: boolean; ratio: number },
  maxRatio = DEFAULT_MAX_DIFF_RATIO,
): VisualDiffStatus {
  if (!comparison.sizeMatches) return "size-changed";
  return comparison.ratio > maxRatio ? "changed" : "same";
}

export function formatVisualDiffMarkdown(results: VisualDiffResult[], blocking: boolean): string {
  const changed = results.filter((r) => r.status === "changed" || r.status === "size-changed");
  const fresh = results.filter((r) => r.status === "new");
  const lines = [
    "### Screenshot comparison",
    "",
    `Compared **${results.length - fresh.length}** screenshot(s) with baselines: **${changed.length}** changed, ${fresh.length} without a baseline.` +
      (blocking ? "" : " (Report only: not failing the build.)"),
  ];
  if (changed.length > 0) {
    lines.push("", "| Device | Screen | Change | Diff image |", "|---|---|---|---|");
    for (const r of changed) {
      const change = r.status === "size-changed" ? "screen size changed" : `${((r.ratio ?? 0) * 100).toFixed(2)}% of pixels`;
      lines.push(`| ${r.device} | ${r.screen} | ${change} | ${r.diffPath ? `\`${r.diffPath}\`` : "-"} |`);
    }
    lines.push("", "If a change is intended, update the baselines: `npm run e2e:baselines -- --artifacts-dir <downloaded artifacts>`.");
  }
  return lines.join("\n");
}
