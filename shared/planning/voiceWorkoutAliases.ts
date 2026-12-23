/**
 * Canonical exercise metadata, gym-slang alias dictionary, and fuzzy exercise
 * resolution for the Voice-First Gym Logger.
 */

import type { VoiceWorkoutRecentExercise } from "../api";
import { EXERCISE_LIBRARY, type LibraryExercise, type Muscle } from "./exerciseLibrary";
import { levenshteinDistance } from "./sttCleanup";

export type CanonicalMeta = {
  id: string;
  name: string;
  muscleGroup: string;
  equipment: string;
};

const MUSCLE_TO_GROUP: Record<Muscle, string> = {
  chest: "Chest",
  back: "Back",
  shoulders: "Shoulders",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  biceps: "Biceps",
  triceps: "Triceps",
  calves: "Calves",
  core: "Core",
};

export function capitalizeWord(word: string): string {
  return word.length > 0 ? word[0].toUpperCase() + word.slice(1) : word;
}

export function toMeta(ex: LibraryExercise): CanonicalMeta {
  const muscleGroup = MUSCLE_TO_GROUP[ex.primary[0]];
  const equip = ex.equipment[0] ? capitalizeWord(ex.equipment[0]) : "Other";
  return {
    id: ex.id,
    name: ex.name,
    muscleGroup,
    equipment: equip,
  };
}

export const CANONICAL_BY_ID = new Map<string, CanonicalMeta>(
  EXERCISE_LIBRARY.map((ex) => [ex.id.toLowerCase(), toMeta(ex)]),
);
export const CANONICAL_BY_NAME = new Map<string, CanonicalMeta>(
  EXERCISE_LIBRARY.map((ex) => [ex.name.toLowerCase(), toMeta(ex)]),
);

/** Common gym slang & abbreviations mapped to EXERCISE_LIBRARY ids. */
export const BUILTIN_GYM_ALIASES: Record<string, string> = {
  // Chest
  "bench": "ex-bench-press",
  "bench press": "ex-bench-press",
  "flat bench": "ex-bench-press",
  "barbell bench": "ex-bench-press",
  "bb bench": "ex-bench-press",
  "incline bench": "ex-incline-bench",
  "incline barbell": "ex-incline-bench",
  "incline bb": "ex-incline-bench",
  "db bench": "ex-db-bench",
  "dumbbell bench": "ex-db-bench",
  "flat db": "ex-db-bench",
  "incline db": "ex-incline-db-bench",
  "incline db press": "ex-incline-db-bench",
  "incline dumbbell": "ex-incline-db-bench",
  "incline dumbbell press": "ex-incline-db-bench",
  "incline": "ex-incline-db-bench",
  "chest press": "machine-chest-press",
  "machine chest press": "machine-chest-press",
  "cable fly": "ex-cable-fly",
  "cable flies": "ex-cable-fly",
  "chest fly": "ex-cable-fly",
  "pec deck": "ex-pec-deck",
  "dips": "ex-dips-chest",
  "chest dips": "ex-dips-chest",
  "pushup": "ex-pushups",
  "pushups": "ex-pushups",
  "push up": "ex-pushups",
  "push ups": "ex-pushups",

  // Back
  "deadlift": "ex-deadlift",
  "deadlifts": "ex-deadlift",
  "dl": "ex-deadlift",
  "conventional deadlift": "ex-deadlift",
  "barbell row": "ex-barbell-row",
  "bb row": "ex-barbell-row",
  "bent over row": "ex-barbell-row",
  "pendlay row": "ex-barbell-row",
  "db row": "ex-db-row",
  "dumbbell row": "ex-db-row",
  "single arm row": "ex-db-row",
  "one arm row": "ex-db-row",
  "chest supported row": "chest-supported-db-row",
  "lat pulldown": "ex-lat-pulldown",
  "lat pull down": "ex-lat-pulldown",
  "lat pull": "ex-lat-pulldown",
  "pulldown": "ex-lat-pulldown",
  "pulldowns": "ex-lat-pulldown",
  "cable row": "ex-seated-cable-row",
  "seated row": "ex-seated-cable-row",
  "seated cable row": "ex-seated-cable-row",
  "t bar row": "ex-t-bar-row",
  "t-bar row": "ex-t-bar-row",
  "pullup": "ex-pullup",
  "pullups": "ex-pullup",
  "pull up": "ex-pullup",
  "pull ups": "ex-pullup",
  "chinup": "ex-chinup",
  "chinups": "ex-chinup",
  "chin up": "ex-chinup",
  "chin ups": "ex-chinup",
  "face pull": "ex-face-pull",
  "face pulls": "ex-face-pull",
  "facepull": "ex-face-pull",

  // Shoulders
  "ohp": "ex-ohp",
  "overhead press": "ex-ohp",
  "military press": "ex-ohp",
  "shoulder press": "ex-db-shoulder-press",
  "db shoulder press": "ex-db-shoulder-press",
  "dumbbell shoulder press": "ex-db-shoulder-press",
  "arnold press": "ex-arnold-press",
  "lat raise": "ex-db-lat-raise",
  "lat raises": "ex-db-lat-raise",
  "lateral raise": "ex-db-lat-raise",
  "lateral raises": "ex-db-lat-raise",
  "side raises": "ex-db-lat-raise",
  "db lateral raise": "ex-db-lat-raise",
  "cable lateral raise": "ex-cable-lat-raise",
  "rear delt fly": "ex-rear-delt-fly",
  "reverse fly": "ex-rear-delt-fly",
  "reverse pec deck": "reverse-pec-deck",

  // Legs
  "squat": "ex-squat",
  "squats": "ex-squat",
  "back squat": "ex-squat",
  "back squats": "ex-squat",
  "front squat": "ex-front-squat",
  "leg press": "ex-leg-press",
  "hack squat": "ex-hack-squat",
  "goblet squat": "goblet-squat",
  "bulgarian": "ex-bulgarian-split-squat",
  "bulgarian split squat": "ex-bulgarian-split-squat",
  "bulgarian split squats": "ex-bulgarian-split-squat",
  "bss": "ex-bulgarian-split-squat",
  "split squat": "ex-bulgarian-split-squat",
  "lunges": "ex-lunges",
  "walking lunges": "ex-lunges",
  "leg extension": "ex-leg-extension",
  "leg extensions": "ex-leg-extension",
  "leg ext": "ex-leg-extension",
  "rdl": "ex-rdl",
  "rdls": "ex-rdl",
  "romanian deadlift": "ex-rdl",
  "db rdl": "ex-db-rdl",
  "dumbbell rdl": "ex-db-rdl",
  "leg curl": "ex-lying-leg-curl",
  "leg curls": "ex-lying-leg-curl",
  "hamstring curl": "ex-lying-leg-curl",
  "lying leg curl": "ex-lying-leg-curl",
  "seated leg curl": "ex-seated-leg-curl",
  "hip thrust": "ex-hip-thrust",
  "hip thrusts": "ex-hip-thrust",
  "glute bridge": "glute-bridge",
  "calf raise": "ex-standing-calf-raise",
  "calf raises": "ex-standing-calf-raise",
  "calves": "ex-standing-calf-raise",
  "seated calf raise": "ex-seated-calf-raise",

  // Arms
  "barbell curl": "ex-barbell-curl",
  "bb curl": "ex-barbell-curl",
  "bicep curl": "ex-db-curl",
  "bicep curls": "ex-db-curl",
  "curls": "ex-db-curl",
  "db curl": "ex-db-curl",
  "db curls": "ex-db-curl",
  "dumbbell curl": "ex-db-curl",
  "incline curl": "ex-incline-db-curl",
  "incline db curl": "ex-incline-db-curl",
  "hammer curl": "ex-hammer-curl",
  "hammer curls": "ex-hammer-curl",
  "preacher curl": "ex-preacher-curl",
  "ez bar curl": "ex-preacher-curl",
  "ez curl": "ex-preacher-curl",
  "cable curl": "ex-cable-curl",
  "tricep pushdown": "ex-tricep-pushdown",
  "triceps pushdown": "ex-tricep-pushdown",
  "rope pushdown": "ex-tricep-pushdown",
  "pushdown": "ex-tricep-pushdown",
  "pushdowns": "ex-tricep-pushdown",
  "overhead extension": "ex-overhead-tricep-ext",
  "overhead tricep": "ex-overhead-tricep-ext",
  "tricep extension": "ex-overhead-tricep-ext",
  "skull crusher": "ex-skull-crusher",
  "skull crushers": "ex-skull-crusher",
  "skullcrusher": "ex-skull-crusher",
  "close grip bench": "ex-close-grip-bench",
  "cgbp": "ex-close-grip-bench",

  // Core
  "leg raise": "ex-hanging-leg-raise",
  "hanging leg raise": "ex-hanging-leg-raise",
  "plank": "ex-plank",
  "ab wheel": "ex-ab-wheel",
  "cable crunch": "cable-crunch",
  "russian twist": "russian-twist",
};

export function cleanAliasKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Resolves a spoken exercise phrase to a canonical EXERCISE_LIBRARY entry using:
 * 1. User's learned exercise aliases
 * 2. Built-in gym slang dictionary
 * 3. User's recent exercises
 * 4. Token overlap against EXERCISE_LIBRARY
 */
export function resolveCanonicalExercise(
  rawName: string,
  options?: {
    exerciseAliases?: Record<string, string>;
    recentExercises?: VoiceWorkoutRecentExercise[];
  },
): CanonicalMeta {
  const key = cleanAliasKey(rawName);
  if (!key) {
    return { id: "custom-exercise", name: rawName.trim() || "Custom Exercise", muscleGroup: "Other", equipment: "Other" };
  }

  // 1. User's learned aliases (raw_name -> canonical name or id)
  if (options?.exerciseAliases) {
    for (const [alias, target] of Object.entries(options.exerciseAliases)) {
      if (cleanAliasKey(alias) === key) {
        const byId = CANONICAL_BY_ID.get(target.toLowerCase());
        if (byId) return byId;
        const byName = CANONICAL_BY_NAME.get(target.toLowerCase());
        if (byName) return byName;
        return {
          id: `custom-${cleanAliasKey(target).replace(/\s+/g, "-")}`,
          name: target.trim(),
          muscleGroup: "Other",
          equipment: "Other",
        };
      }
    }
  }

  // 2. Exact canonical name/id match
  const directName = CANONICAL_BY_NAME.get(rawName.trim().toLowerCase());
  if (directName) return directName;
  const directId = CANONICAL_BY_ID.get(rawName.trim().toLowerCase());
  if (directId) return directId;

  // 3. Built-in slang alias exact match
  const builtinId = BUILTIN_GYM_ALIASES[key];
  if (builtinId) {
    const meta = CANONICAL_BY_ID.get(builtinId);
    if (meta) return meta;
  }

  // 4. Recent exercises substring/token match
  if (options?.recentExercises) {
    for (const rec of options.recentExercises) {
      const recKey = cleanAliasKey(rec.name);
      if (recKey === key || (key.length >= 4 && (recKey.includes(key) || key.includes(recKey)))) {
        const meta = (rec.exercise_id && CANONICAL_BY_ID.get(rec.exercise_id.toLowerCase())) || CANONICAL_BY_NAME.get(rec.name.toLowerCase());
        if (meta) return meta;
        return {
          id: rec.exercise_id || `custom-${recKey.replace(/\s+/g, "-")}`,
          name: rec.name,
          muscleGroup: "Other",
          equipment: "Other",
        };
      }
    }
  }

  // 5. Fuzzy token overlap against built-in aliases & library
  const queryTokens = key.split(" ").filter((t) => t.length >= 2);
  let bestScore = 0;
  let bestMeta: CanonicalMeta | null = null;

  for (const [aliasKey, id] of Object.entries(BUILTIN_GYM_ALIASES)) {
    const aliasTokens = aliasKey.split(" ");
    const overlap = queryTokens.filter((t) => aliasTokens.includes(t)).length;
    const score = overlap / Math.max(queryTokens.length, aliasTokens.length);
    if (overlap >= 1 && score > bestScore && score >= 0.5) {
      const meta = CANONICAL_BY_ID.get(id);
      if (meta) {
        bestScore = score;
        bestMeta = meta;
      }
    }
  }
  if (bestMeta) return bestMeta;

  for (const ex of EXERCISE_LIBRARY) {
    const exTokens = cleanAliasKey(ex.name).split(" ");
    const overlap = queryTokens.filter((t) => exTokens.includes(t)).length;
    const score = overlap / Math.max(queryTokens.length, exTokens.length);
    if (overlap >= 1 && score > bestScore && score >= 0.45) {
      bestScore = score;
      bestMeta = toMeta(ex);
    }
  }
  if (bestMeta) return bestMeta;

  // 6. Stage 2 Levenshtein fuzzy fallback against both built-in aliases and canonical library names
  if (key.length >= 4) {
    let bestDist = Infinity;
    let fuzzyMeta: CanonicalMeta | null = null;
    for (const [aliasKey, id] of Object.entries(BUILTIN_GYM_ALIASES)) {
      if (Math.abs(aliasKey.length - key.length) > 3) continue;
      const dist = levenshteinDistance(key, aliasKey);
      const maxAllowed = Math.max(1, Math.floor(Math.max(key.length, aliasKey.length) * 0.28));
      if (dist <= maxAllowed && dist < bestDist) {
        const meta = CANONICAL_BY_ID.get(id);
        if (meta) {
          bestDist = dist;
          fuzzyMeta = meta;
        }
      }
    }
    for (const ex of EXERCISE_LIBRARY) {
      const exKey = cleanAliasKey(ex.name);
      if (Math.abs(exKey.length - key.length) > 3) continue;
      const dist = levenshteinDistance(key, exKey);
      const maxAllowed = Math.max(1, Math.floor(Math.max(key.length, exKey.length) * 0.25));
      if (dist <= maxAllowed && dist < bestDist) {
        bestDist = dist;
        fuzzyMeta = toMeta(ex);
      }
    }
    if (fuzzyMeta) return fuzzyMeta;
  }

  // Fallback: Title-case the spoken phrase cleanly
  const formatted = rawName
    .trim()
    .split(/\s+/)
    .map((w) => (w.length <= 3 && /^(db|bb|rdl|ohp|ez)$/i.test(w) ? w.toUpperCase() : capitalizeWord(w)))
    .join(" ");

  return {
    id: `custom-${key.replace(/\s+/g, "-")}`,
    name: formatted || "Custom Exercise",
    muscleGroup: "Other",
    equipment: "Other",
  };
}

