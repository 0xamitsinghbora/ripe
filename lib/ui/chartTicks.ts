const MAX_TICKS = 5;

export type ChartTicks = { lo: number; hi: number; step: number; ticks: number[] };

/** The next round step up: 1, 2, 5, 10, 20… */
function roundStep(raw: number): number {
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  // The small allowance keeps 0.2 / 0.1 at 2, not just above it.
  return (norm < 1 + 1e-9 ? 1 : norm < 2 + 1e-9 ? 2 : norm < 5 + 1e-9 ? 5 : 10) * mag;
}

/**
 * Round grid lines around [min, max], five at most. `minStep` is the smallest
 * step the labels can tell apart, so two lines never carry the same number.
 */
export function chartTicks(min: number, max: number, minStep: number): ChartTicks {
  if (min === max) {
    const pad = Math.abs(min) * 0.05 || 1;
    min -= pad;
    max += pad;
  }
  let step = Math.max(roundStep((max - min) / (MAX_TICKS - 1)), minStep);
  for (;;) {
    const first = Math.floor(min / step + 1e-9);
    const last = Math.ceil(max / step - 1e-9);
    if (last - first < MAX_TICKS) {
      const ticks = Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toFixed(10)));
      return { lo: ticks[0], hi: ticks[ticks.length - 1], step, ticks };
    }
    step = roundStep(step * 1.5);
  }
}
