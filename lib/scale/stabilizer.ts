import type { ScaleReading } from "./parseScaleReading";
import { toGrams } from "./units";

/**
 * Multi-frame agreement filter for scale readings.
 *
 * Single-frame OCR of a seven-segment display misreads often enough that acting
 * on one frame is unsafe. Requiring several consecutive frames to agree removes
 * nearly all of those misreads and, as a side effect, waits out the scale's
 * settling period — a still-moving value never produces a streak.
 */

export type StabilizerOptions = {
  /** Consecutive agreeing reads required before a value is accepted. */
  requiredMatches?: number;
  /**
   * Allowed spread between agreeing reads, in display units. Zero demands exact
   * repeats, which is right for scales with a stable last digit. Raise it to 1
   * for scales whose final digit flickers.
   */
  tolerance?: number;
  /**
   * Consecutive unreadable frames tolerated before the streak is discarded. A
   * single blurred or glare-hit frame shouldn't lose progress.
   */
  maxMisses?: number;
};

export type StabilizerState = {
  /** True once `requiredMatches` frames have agreed. */
  isStable: boolean;
  /** Accepted reading once stable, otherwise the most recent candidate. */
  reading: ScaleReading | null;
  /** How many agreeing frames are in the current streak. */
  streak: number;
  /** Frames needed to reach stability. */
  required: number;
};

export type ReadingStabilizer = {
  /** Feeds one frame's parse result in and returns the updated state. */
  push: (reading: ScaleReading | null) => StabilizerState;
  /** Clears all accumulated state. */
  reset: () => void;
  /** Current state without feeding a new frame. */
  peek: () => StabilizerState;
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export default function createReadingStabilizer(
  options: StabilizerOptions = {}
): ReadingStabilizer {
  const required = Math.max(1, options.requiredMatches ?? 3);
  const tolerance = Math.max(0, options.tolerance ?? 0);
  const maxMisses = Math.max(0, options.maxMisses ?? 2);

  let streak: ScaleReading[] = [];
  let misses = 0;

  const buildState = (): StabilizerState => {
    const isStable = streak.length >= required;
    if (streak.length === 0) {
      return { isStable: false, reading: null, streak: 0, required };
    }

    const last = streak[streak.length - 1];
    // Median over the streak resists a single off-by-one digit inside an
    // otherwise agreeing run.
    const value = isStable ? median(streak.map((r) => r.value)) : last.value;

    return {
      isStable,
      reading: { ...last, value, grams: toGrams(value, last.unit) },
      streak: streak.length,
      required,
    };
  };

  const agrees = (candidate: ScaleReading, against: ScaleReading): boolean =>
    candidate.unit === against.unit &&
    Math.abs(candidate.value - against.value) <= tolerance;

  return {
    push(reading) {
      if (!reading) {
        misses += 1;
        if (misses > maxMisses) {
          streak = [];
          misses = 0;
        }
        return buildState();
      }

      misses = 0;

      if (streak.length > 0 && agrees(reading, streak[0])) {
        streak.push(reading);
      } else {
        // Value changed: the scale is still settling or the load changed.
        streak = [reading];
      }

      return buildState();
    },

    reset() {
      streak = [];
      misses = 0;
    },

    peek: buildState,
  };
}
