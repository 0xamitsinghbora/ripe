/**
 * Finds the cooking time written inside a recipe step ("cook on low for 3
 * minutes", "pressure cook 2 whistles or 10-12 min", "rest for 30 sec") so cook
 * mode can offer a timer inside the step. Ranges use the upper bound: stopping
 * early is easy, under-cooking is not.
 */
export type StepTimer = {
  /** Timer length in seconds. */
  seconds: number;
  /** Where the time phrase sits in the step text, to underline it. */
  start: number;
  end: number;
};

const WORD_NUMBERS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  "forty-five": 45,
  sixty: 60,
};

const NUMBER = String.raw`(\d+(?:[.,]\d+)?|½|half|a|an|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty-five|forty|sixty)`;
const RANGE = String.raw`${NUMBER}(?:\s*(?:-|–|to)\s*${NUMBER})?`;
const UNIT = String.raw`(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)`;
const TIME_RE = new RegExp(String.raw`(?<![\w.])${RANGE}(\s+and\s+a\s+half)?\s*${UNIT}\b`, "i");

function toNumber(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const lower = raw.toLowerCase();
  if (lower === "½" || lower === "half") return 0.5;
  if (lower in WORD_NUMBERS) return WORD_NUMBERS[lower];
  const value = Number(lower.replace(",", "."));
  return Number.isFinite(value) ? value : undefined;
}

function unitSeconds(unit: string): number {
  const u = unit.toLowerCase();
  if (u.startsWith("h")) return 3600;
  if (u.startsWith("s")) return 1;
  return 60;
}

/** The first cooking time in a step, or null when the step has none. */
export function parseStepTimer(text: string): StepTimer | null {
  const match = TIME_RE.exec(text);
  if (!match) return null;
  const [phrase, low, high, andHalf, unit] = match;
  // A bare "m" or "s" is too ambiguous unless it follows a digit directly ("10m").
  if (/^[ms]$/i.test(unit) && !/\d\s*[ms]$/i.test(phrase)) return null;
  const amount = toNumber(high) ?? toNumber(low);
  if (amount === undefined || amount <= 0) return null;
  const seconds = Math.round((amount + (andHalf ? 0.5 : 0)) * unitSeconds(unit));
  // Longer than 12 hours is soaking or setting curd, not a step timer.
  if (seconds > 12 * 3600) return null;
  return { seconds, start: match.index, end: match.index + phrase.length };
}

/** "1:57", or "1:02:05" past an hour, for the timer card. */
export function formatTimer(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}
