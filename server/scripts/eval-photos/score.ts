/**
 * Scoring for the weighed-plate photo eval (ISS-052): pairs what the photo
 * pipeline found with what was weighed, and measures the error. Pure, so the
 * maths is tested apart from the model.
 */

/** One weighed food on a plate, as written in `ground-truth.json`. */
export type TruthFood = {
  name: string;
  /** Other names the pipeline may use for it ("chawal", "steamed rice"). */
  aliases?: string[];
  grams: number;
  /** Measured or label kcal. Left out: worked out from the pipeline's own kcal per gram. */
  kcal?: number;
  /** What it was served in ("katori", "plate", "glass"). */
  container?: string;
};

export type Plate = {
  id: string;
  /** "north", "south", "east", "west", "gujarati", "bengali"... */
  cuisine: string;
  /** "home" or "canteen" light. */
  light?: string;
  /** Photo files next to `ground-truth.json`: top-down and ~45° shots. */
  photos: string[];
  foods: TruthFood[];
};

/** One food the pipeline reported. */
export type FoundFood = { name: string; grams: number; kcal: number };

export type FoodScore = {
  truth: string;
  /** Unset: the pipeline missed it. */
  found?: string;
  trueGrams: number;
  foundGrams: number;
  trueKcal: number;
  foundKcal: number;
  /** True kcal came from the pipeline's kcal per gram, not the scale or a label. */
  kcalDerived: boolean;
};

export type PhotoScore = {
  foods: FoodScore[];
  /** Foods reported that match nothing weighed. */
  extra: FoundFood[];
  /** Plate totals, extras included. */
  gramsError: number;
  kcalError: number;
};

const words = (text: string) =>
  new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 1),
  );

/** Word overlap of two names, 0–1 (Jaccard). */
export function nameSimilarity(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / (x.size + y.size - shared);
}

function bestSimilarity(truth: TruthFood, found: FoundFood): number {
  return Math.max(...[truth.name, ...(truth.aliases ?? [])].map((n) => nameSimilarity(n, found.name)));
}

/**
 * Pairs weighed foods with reported ones, most alike first, each used once.
 * Names that share no word don't pair: that food was missed, and the
 * reported one is an extra.
 */
export function matchFoods(truth: TruthFood[], found: FoundFood[]): { pairs: [number, number][]; extra: number[] } {
  const candidates: { t: number; f: number; score: number }[] = [];
  truth.forEach((tf, t) => {
    found.forEach((ff, f) => {
      const score = bestSimilarity(tf, ff);
      if (score > 0) candidates.push({ t, f, score });
    });
  });
  candidates.sort((a, b) => b.score - a.score);
  const usedT = new Set<number>();
  const usedF = new Set<number>();
  const pairs: [number, number][] = [];
  for (const { t, f } of candidates) {
    if (usedT.has(t) || usedF.has(f)) continue;
    usedT.add(t);
    usedF.add(f);
    pairs.push([t, f]);
  }
  return { pairs, extra: found.map((_, f) => f).filter((f) => !usedF.has(f)) };
}

/** |found − true| / true; 0 when both are 0. */
export function relativeError(found: number, truth: number): number {
  if (truth === 0) return found === 0 ? 0 : 1;
  return Math.abs(found - truth) / truth;
}

export function scorePhoto(plate: Plate, found: FoundFood[]): PhotoScore {
  const { pairs, extra } = matchFoods(plate.foods, found);
  const pairOf = new Map(pairs);
  const foods = plate.foods.map((tf, t): FoodScore => {
    const f = pairOf.get(t);
    const ff = f === undefined ? undefined : found[f];
    const kcalPerGram = ff && ff.grams > 0 ? ff.kcal / ff.grams : undefined;
    const trueKcal = tf.kcal ?? (kcalPerGram === undefined ? 0 : kcalPerGram * tf.grams);
    return {
      truth: tf.name,
      found: ff?.name,
      trueGrams: tf.grams,
      foundGrams: ff?.grams ?? 0,
      trueKcal,
      foundKcal: ff?.kcal ?? 0,
      kcalDerived: tf.kcal === undefined,
    };
  });
  const extras = extra.map((f) => found[f]);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const foundGrams = sum(foods.map((s) => s.foundGrams)) + sum(extras.map((e) => e.grams));
  const foundKcal = sum(foods.map((s) => s.foundKcal)) + sum(extras.map((e) => e.kcal));
  return {
    foods,
    extra: extras,
    gramsError: relativeError(foundGrams, sum(foods.map((s) => s.trueGrams))),
    kcalError: relativeError(foundKcal, sum(foods.map((s) => s.trueKcal))),
  };
}

export type Summary = {
  photos: number;
  /** Mean and median absolute % error per plate (0.25 = 25%). */
  plateGrams: { mean: number; median: number };
  plateKcal: { mean: number; median: number };
  /** Per weighed food that was found. */
  foodGrams: { mean: number; median: number };
  foodKcal: { mean: number; median: number };
  /** Share of weighed foods the pipeline missed. */
  missedShare: number;
  /** Extra foods reported per photo. */
  extrasPerPhoto: number;
};

function stats(xs: number[]): { mean: number; median: number } {
  if (xs.length === 0) return { mean: 0, median: 0 };
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return {
    mean: xs.reduce((a, b) => a + b, 0) / xs.length,
    median: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
  };
}

export function summarize(scores: PhotoScore[]): Summary {
  const foods = scores.flatMap((s) => s.foods);
  const hit = foods.filter((f) => f.found !== undefined);
  return {
    photos: scores.length,
    plateGrams: stats(scores.map((s) => s.gramsError)),
    plateKcal: stats(scores.map((s) => s.kcalError)),
    foodGrams: stats(hit.map((f) => relativeError(f.foundGrams, f.trueGrams))),
    foodKcal: stats(hit.map((f) => relativeError(f.foundKcal, f.trueKcal))),
    missedShare: foods.length ? (foods.length - hit.length) / foods.length : 0,
    extrasPerPhoto: scores.length ? scores.reduce((n, s) => n + s.extra.length, 0) / scores.length : 0,
  };
}

/** Checks a `ground-truth.json` and says what is wrong with it. */
export function readPlate(raw: unknown, dir: string): Plate {
  const fail = (why: string): never => {
    throw new Error(`${dir}/ground-truth.json: ${why}`);
  };
  if (typeof raw !== "object" || raw === null) fail("not an object");
  const p = raw as Record<string, unknown>;
  if (typeof p.id !== "string") fail("`id` must be a string");
  if (typeof p.cuisine !== "string") fail("`cuisine` must be a string");
  if (!Array.isArray(p.photos) || p.photos.length === 0 || !p.photos.every((x) => typeof x === "string"))
    fail("`photos` must list at least one file");
  if (!Array.isArray(p.foods) || p.foods.length === 0) fail("`foods` must list at least one food");
  const foods = (p.foods as unknown[]).map((f, i): TruthFood => {
    const food = f as Record<string, unknown>;
    if (typeof food.name !== "string") fail(`foods[${String(i)}].name must be a string`);
    if (typeof food.grams !== "number" || food.grams <= 0) fail(`foods[${String(i)}].grams must be a positive number`);
    return food as unknown as TruthFood;
  });
  return { ...(p as unknown as Plate), foods };
}
