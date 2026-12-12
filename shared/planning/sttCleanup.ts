/**
 * Zero-ML Post-STT Cleanup, Dynamic Vocabulary Biasing, and Diet Parser (< 100 KB).
 *
 * Implements the 3-stage deterministic pipeline from
 * `docs/voice_first_gym_logger_specification.md`:
 *   Stage 1: Normalization (fillers, spoken numbers, standard units)
 *   Stage 2: Homophone & Levenshtein fuzzy correction
 *   Stage 3: Structured extraction (Diet & Workout)
 */

export const MAX_BIASING_STRINGS = 95;

export const WORKOUT_BIASING_STRINGS: readonly string[] = [
  // Units & structure
  "sets",
  "reps",
  "kg",
  "kilos",
  "lbs",
  "pounds",
  "RPE",
  "RIR",
  "PR",
  "superset",
  "dropset",
  "warmup",
  "AMRAP",
  "plates",
  // Common exercises prone to misrecognition
  "RDL",
  "DB",
  "EZ bar",
  "OHP",
  "lat pulldown",
  "incline dumbbell press",
  "incline DB",
  "barbell row",
  "Bulgarian split squat",
  "face pulls",
  "tricep pushdown",
  "hammer curls",
  "leg press",
  "calf raises",
  "deadlift",
  "bench press",
  "overhead press",
  "pull ups",
  "dips",
  "skull crusher",
  "hip thrust",
  "cable fly",
  "pec deck",
  "preacher curl",
  "lateral raise",
];

export const DIET_BIASING_STRINGS: readonly string[] = [
  // Units
  "grams",
  "ml",
  "scoop",
  "scoops",
  "bowl",
  "katori",
  "slice",
  "tbsp",
  "tsp",
  "cup",
  // Foods & supplements prone to misrecognition
  "whey protein",
  "creatine",
  "paneer",
  "roti",
  "chapati",
  "phulka",
  "dal",
  "paratha",
  "poha",
  "upma",
  "idli",
  "dosa",
  "sambar",
  "oats",
  "chia seeds",
  "peanut butter",
  "chicken breast",
  "egg whites",
  "curd",
  "dahi",
  "chaas",
  "lassi",
  "rajma",
  "chole",
  "chawal",
  "biryani",
  "pulao",
  "khichdi",
  "sabzi",
  "bhurji",
  "thepla",
  "dhokla",
  "chai",
];

function dedupeBiasingStrings(items: readonly string[], limit = MAX_BIASING_STRINGS): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= limit) break;
  }
  return result;
}

/** Combines top 20 recent exercises with core gym terminology (< 100 phrases). */
export function buildWorkoutBiasingStrings(
  recentExerciseNames: readonly string[] = [],
  extraTerms: readonly string[] = [],
): string[] {
  const topRecent = recentExerciseNames.slice(0, 20);
  return dedupeBiasingStrings([...topRecent, ...extraTerms, ...WORKOUT_BIASING_STRINGS]);
}

/** Combines top 30 frequent foods with diet units & regional terms (< 100 phrases). */
export function buildDietBiasingStrings(
  frequentFoodNames: readonly string[] = [],
  extraTerms: readonly string[] = [],
): string[] {
  const topFoods = frequentFoodNames.slice(0, 30);
  return dedupeBiasingStrings([...topFoods, ...extraTerms, ...DIET_BIASING_STRINGS]);
}

const ONES: Record<string, number> = {
  zero: 0,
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
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

/** Converts spoken numbers ("two", "half", "one and a half", "twenty five", "one hundred and fifty") to digits. */
export function replaceSpokenNumbers(text: string): string {
  let out = text;

  // "one and a half" -> "1.5", "two and half" -> "2.5"
  out = out.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+and\s+(?:a\s+)?half\b/gi,
    (_m, whole: string) => {
      const n = ONES[whole.toLowerCase()];
      return String(n + 0.5);
    },
  );

  // Compound tens + ones: "twenty five" -> "25"
  out = out.replace(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-]+(one|two|three|four|five|six|seven|eight|nine)\b/gi,
    (_m, ten: string, one: string) => {
      const t = TENS[ten.toLowerCase()] ?? 0;
      const o = ONES[one.toLowerCase()] ?? 0;
      return String(t + o);
    },
  );

  // Standalone "half" (e.g. "half bowl", "half scoop") -> "0.5"
  out = out.replace(/\bhalf\b(?=\s+(?:a\s+)?(?:bowl|katori|cup|scoop|roti|chapati|glass|plate|tbsp|tsp|kg|g|ml|lb|lbs)\b)/gi, "0.5");

  // Single tens & ones
  out = out.replace(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/gi,
    (m) => String(TENS[m.toLowerCase()] ?? m),
  );
  out = out.replace(
    /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/gi,
    (m) => String(ONES[m.toLowerCase()] ?? m),
  );

  // Hundreds after 1..9 conversion: "1 hundred and 50" -> "150", "2 hundred" -> "200"
  out = out.replace(
    /\b([1-9])\s+hundred(?:\s+and\s+(\d{1,2}))?\b/gi,
    (_m, h: string, rest: string | undefined) =>
      String(parseInt(h, 10) * 100 + (rest ? parseInt(rest, 10) : 0)),
  );

  return out;
}

function stripHesitationFillers(text: string, stripActually = false): string {
  let out = text.replace(/\b(?:uh+|um+|erm+|hmm+)\b[,.]?/gi, " ");
  if (stripActually) {
    out = out.replace(/\bactually\b[,.]?/gi, " ");
  }
  return out.replace(/\s+/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
}

function standardizeUnits(text: string, mode: "workout" | "diet"): string {
  let out = text
    .replace(/(\d+(?:\.\d+)?)\s*(?:kilograms?|kilos?)\b/gi, "$1 kg")
    .replace(/(\d+(?:\.\d+)?)\s*pounds?\b/gi, "$1 lbs");
  if (mode === "diet") {
    out = out.replace(/(\d+(?:\.\d+)?)\s*(?:grams?|gms?)\b/gi, "$1 g");
  }
  return out;
}

const WORKOUT_UNITS = new Set([
  "set",
  "sets",
  "rep",
  "reps",
  "kg",
  "kilo",
  "kilos",
  "lb",
  "lbs",
  "pound",
  "pounds",
  "minute",
  "minutes",
  "min",
  "mins",
  "second",
  "seconds",
  "sec",
  "secs",
  "rir",
  "plate",
  "plates",
]);

const WORKOUT_UNIT_ALIASES: Record<string, string> = {
  sides: "sets",
  side: "set",
  sex: "sets",
  sits: "sets",
  steps: "sets",
  labs: "reps",
  lab: "rep",
  raps: "reps",
  rap: "rep",
  wraps: "reps",
  wrap: "rep",
  rips: "reps",
  apps: "reps",
  caps: "reps",
};

const COMMON_WORKOUT_STT_FIXES: readonly [RegExp, string][] = [
  [/\b(?:sex|sides?)\s+of\b/gi, "sets of"],
  [/\b(?:dinosaurs?|dinosaur)\s+of\b/gi, "3 sets of"],
  [/\blot pulldown\b/gi, "lat pulldown"],
  [/\blad pulldown\b/gi, "lat pulldown"],
  [/\blat pull down\b/gi, "lat pulldown"],
  [/\brdl['’]?s\b/gi, "RDL"],
  [/\brdls\b/gi, "RDL"],
  [/\bdba\b/gi, "DB"],
  [/\b(?:dumble|dumbell|dumb bell)\b/gi, "dumbbell"],
  [/\bbarbel\b/gi, "barbell"],
  [/\bdead lift\b/gi, "deadlift"],
  [/\bin climb\b/gi, "incline"],
  [/\bbicycles?\b(?!\s+crunch)/gi, "bicep curls"],
  [/\b(?:bicep|biceps|bhai\s+sahab|bhai\s+sab)\s+girls?\b/gi, "bicep curl"],
  [/\bhammer\s+girls?\b/gi, "hammer curl"],
  [/\bpreacher\s+girls?\b/gi, "preacher curl"],
  [/\bway protein\b/gi, "whey protein"],
  [/\b(?:are pe|rp)\s*(\d+(?:\.\d+)?)\b/gi, "RPE $1"],
];

/**
 * Slot-based unit repair: fixes garbled units ONLY when they immediately follow
 * a number (`"3 sides"` -> `"3 sets"`, `"12 labs"` -> `"12 reps"`), using
 * known phonetic aliases plus distance-1 fuzzy match against `"sets"` / `"reps"`.
 */
function repairWorkoutUnitSlots(text: string): string {
  return text.replace(/\b(\d+(?:\.\d+)?)\s+([a-z]+)\b/gi, (match, num: string, rawWord: string) => {
    const word = rawWord.toLowerCase();
    if (WORKOUT_UNITS.has(word)) return match;
    const alias = WORKOUT_UNIT_ALIASES[word];
    if (alias) return `${num} ${alias}`;
    if (word.length >= 4) {
      if (levenshteinDistance(word, "sets") === 1) return `${num} sets`;
      if (levenshteinDistance(word, "reps") === 1) return `${num} reps`;
    }
    return match;
  });
}

const COMMON_DIET_STT_FIXES: readonly [RegExp, string][] = [
  [/\bway protein\b/gi, "whey protein"],
  [/\bway\b(?=\s+(?:protein|scoop|scoops|shake))/gi, "whey"],
  [/\b(?:doll|daal)\b/gi, "dal"],
  [/\b(?:panir|paner)\b/gi, "paneer"],
  [/\b(?:rotti|rotee)\b/gi, "roti"],
  [/\brottis\b/gi, "rotis"],
  [/\bchapatti\b/gi, "chapati"],
  [/\bcreatin\b/gi, "creatine"],
  [/\bidly\b/gi, "idli"],
  [/\bdossa\b/gi, "dosa"],
  [/\bcurt\b/gi, "curd"],
];

function applyFixPairs(text: string, pairs: readonly [RegExp, string][]): string {
  let out = text;
  for (const [pattern, replacement] of pairs) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/** Stage 1 + Stage 2 deterministic cleanup for workout transcripts. */
export function cleanWorkoutSpeechText(raw: string): string {
  const noFillers = stripHesitationFillers(raw, false);
  const withNumbers = replaceSpokenNumbers(noFillers);
  const slotFixed = repairWorkoutUnitSlots(withNumbers);
  const fixed = applyFixPairs(slotFixed, COMMON_WORKOUT_STT_FIXES);
  return standardizeUnits(fixed, "workout");
}

/** Stage 1 + Stage 2 deterministic cleanup for diet transcripts. */
export function cleanDietSpeechText(raw: string): string {
  const noFillers = stripHesitationFillers(raw, true);
  const withNumbers = replaceSpokenNumbers(noFillers);
  const fixed = applyFixPairs(withNumbers, COMMON_DIET_STT_FIXES);
  return standardizeUnits(fixed, "diet");
}

/** Iterative Levenshtein edit distance for Stage 2 fuzzy matching. */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

/**
 * Picks the best hypothesis from native STT `results[]` alternatives by
 * rewarding domain vocabulary hits (numbers, units, biasing hints) on top of
 * native confidence.
 */
export function pickBestSpeechAlternative(
  alternatives: readonly { transcript: string; confidence?: number }[],
  biasingHints: readonly string[] = [],
): string {
  if (alternatives.length === 0) return "";
  if (alternatives.length === 1) return alternatives[0].transcript;

  const hintWords = new Set<string>();
  for (const hint of biasingHints) {
    for (const token of hint.toLowerCase().split(/\s+/)) {
      if (token.length >= 2) hintWords.add(token);
    }
  }

  let bestTranscript = alternatives[0].transcript;
  let bestScore = -Infinity;

  for (let idx = 0; idx < alternatives.length; idx++) {
    const alt = alternatives[idx];
    const text = alt.transcript.trim();
    if (!text) continue;

    const lower = text.toLowerCase();
    let score = typeof alt.confidence === "number" && alt.confidence >= 0 ? alt.confidence : 0.5 - idx * 0.05;

    if (/\d/.test(lower)) score += 0.2;
    if (/\b(?:sets?|reps?|kg|lbs?|kilos?|pounds?|rpe|grams?|g|ml|scoop|bowl|katori|roti|dal|paneer)\b/.test(lower)) {
      score += 0.25;
    }

    let hintMatches = 0;
    for (const token of lower.split(/[^a-z0-9]+/)) {
      if (token.length >= 2 && hintWords.has(token)) {
        hintMatches++;
      }
    }
    score += Math.min(0.6, hintMatches * 0.15);

    if (score > bestScore) {
      bestScore = score;
      bestTranscript = alt.transcript;
    }
  }

  return bestTranscript;
}

export type ParsedDietItem = {
  foodName: string;
  foodId?: string;
  quantity: number;
  unit: string;
};

export type ParsedDietLog = {
  rawTranscript: string;
  mealType?: "breakfast" | "lunch" | "dinner" | "snack";
  items: ParsedDietItem[];
  confidence: "high" | "medium" | "low";
};

const KNOWN_DIET_UNITS: Record<string, string> = {
  g: "g",
  gram: "g",
  grams: "g",
  gm: "g",
  gms: "g",
  kg: "kg",
  ml: "ml",
  l: "l",
  liter: "l",
  liters: "l",
  scoop: "scoop",
  scoops: "scoop",
  bowl: "bowl",
  bowls: "bowl",
  katori: "bowl",
  katoris: "bowl",
  cup: "cup",
  cups: "cup",
  slice: "slice",
  slices: "slice",
  tbsp: "tbsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  tsp: "tsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  piece: "piece",
  pieces: "piece",
  glass: "glass",
  glasses: "glass",
  plate: "plate",
  plates: "plate",
};

function singularizeFoodName(name: string): string {
  const clean = name.trim();
  if (/^rotis$/i.test(clean)) return "Roti";
  if (/^chapatis$/i.test(clean)) return "Chapati";
  if (/^parathas$/i.test(clean)) return "Paratha";
  if (/^idlis$/i.test(clean)) return "Idli";
  if (/^dosas$/i.test(clean)) return "Dosa";
  if (/^eggs$/i.test(clean)) return "Egg";
  if (/^bananas$/i.test(clean)) return "Banana";
  if (/^apples$/i.test(clean)) return "Apple";
  if (/^almonds$/i.test(clean)) return "Almonds";
  if (/^oats$/i.test(clean)) return "Oats";
  return clean
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ");
}

function detectMealType(text: string): ParsedDietLog["mealType"] {
  if (/\bbreakfast\b/i.test(text)) return "breakfast";
  if (/\blunch\b/i.test(text)) return "lunch";
  if (/\bdinner\b/i.test(text)) return "dinner";
  if (/\bsnack\b/i.test(text)) return "snack";
  return undefined;
}

/**
 * Stage 3 Diet Extractor: parses a cleaned meal transcript like
 * `"2 rotis, 1 bowl dal, 150 grams paneer"` into structured `ParsedDietLog`.
 */
export function parseDietTranscript(rawTranscript: string): ParsedDietLog {
  const cleaned = cleanDietSpeechText(rawTranscript);
  const mealType = detectMealType(cleaned);

  const body = cleaned
    .replace(/\b(?:i\s+had|i\s+ate|had|ate|for\s+(?:breakfast|lunch|dinner|snack))\b/gi, " ")
    .trim();

  const segments = body
    .split(/(?:,|\band\b|\bwith\b|\bplus\b|;|\n)+/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: ParsedDietItem[] = [];
  for (const seg of segments) {
    const qtyMatch = /^(\d+(?:\.\d+)?)\s*(?:([a-zA-Z]+)\s+)?(?:of\s+)?(.+)$/.exec(seg);
    if (qtyMatch) {
      const quantity = parseFloat(qtyMatch[1]);
      const maybeUnit = qtyMatch[2] ? qtyMatch[2].toLowerCase() : undefined;
      const rest = qtyMatch[3].trim();
      if (maybeUnit && maybeUnit in KNOWN_DIET_UNITS) {
        items.push({
          foodName: singularizeFoodName(rest),
          quantity,
          unit: KNOWN_DIET_UNITS[maybeUnit],
        });
      } else {
        const combinedFood = maybeUnit ? `${maybeUnit} ${rest}` : rest;
        items.push({
          foodName: singularizeFoodName(combinedFood),
          quantity,
          unit: "piece",
        });
      }
      continue;
    }

    // No explicit quantity (e.g. "black coffee", "curd") -> default 1 serving
    if (/[a-zA-Z]{2,}/.test(seg)) {
      items.push({
        foodName: singularizeFoodName(seg),
        quantity: 1,
        unit: "serving",
      });
    }
  }

  const confidence: ParsedDietLog["confidence"] =
    items.length === 0
      ? "low"
      : items.every((it) => it.unit !== "serving")
        ? "high"
        : "medium";

  return {
    rawTranscript,
    ...(mealType ? { mealType } : {}),
    items,
    confidence,
  };
}
