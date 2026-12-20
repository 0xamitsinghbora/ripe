import { Skia } from "@shopify/react-native-skia";

/**
 * Monotone cubic (Fritsch–Carlson): smooth like a spline, but never overshoots
 * between points, so a dip in the curve is always a dip in the data.
 */
export function monotonePath(pts: { x: number; y: number }[]) {
  const path = Skia.Path.Make();
  const n = pts.length;
  if (n === 0) return path;
  path.moveTo(pts[0].x, pts[0].y);
  if (n === 1) return path;

  const d = pts.slice(0, -1).map((p, k) => (pts[k + 1].y - p.y) / (pts[k + 1].x - p.x));
  const t = pts.map((_, k) => {
    if (k === 0) return d[0];
    if (k === n - 1) return d[n - 2];
    return d[k - 1] * d[k] <= 0 ? 0 : (d[k - 1] + d[k]) / 2;
  });
  for (let k = 0; k < n - 1; k++) {
    if (d[k] === 0) {
      t[k] = 0;
      t[k + 1] = 0;
      continue;
    }
    const a = t[k] / d[k];
    const b = t[k + 1] / d[k];
    const s = a * a + b * b;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      t[k] = tau * a * d[k];
      t[k + 1] = tau * b * d[k];
    }
  }
  for (let k = 0; k < n - 1; k++) {
    const p = pts[k];
    const q = pts[k + 1];
    const h = (q.x - p.x) / 3;
    path.cubicTo(p.x + h, p.y + t[k] * h, q.x - h, q.y - t[k + 1] * h, q.x, q.y);
  }
  return path;
}
