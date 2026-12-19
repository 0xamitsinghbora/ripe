/**
 * Deterministic Voice-First Gym Logger parser & gym-slang normalizer.
 *
 * Powers:
 * 1. Offline / fallback parsing when the network or Gemini is unavailable.
 * 2. Canonical exercise normalization & alias matching shared by server and client.
 * 3. Phase 2 live "AirPods-First" 3-4 word shorthand set parsing.
 */

import { kgToLbs, round1 } from "../math";
import type {
  VoiceWorkoutExercise,
  VoiceWorkoutParseRequest,
  VoiceWorkoutParseResponse,
  VoiceWorkoutRecentExercise,
  VoiceWorkoutSet,
  VoiceWorkoutSetType,
} from "../api";
import { EXERCISE_LIBRARY, type LibraryExercise, type Muscle } from "./exerciseLibrary";
import {
  cleanWorkoutSpeechText,
  levenshteinDistance,
} from "./sttCleanup";
import type { WeightUnit } from "../domain";

type CanonicalMeta = {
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

function capitalizeWord(word: string): string {
  return word.length > 0 ? word[0].toUpperCase() + word.slice(1) : word;
}

function toMeta(ex: LibraryExercise): CanonicalMeta {
  const muscleGroup = MUSCLE_TO_GROUP[ex.primary[0]];
  const equip = ex.equipment[0] ? capitalizeWord(ex.equipment[0]) : "Other";
  return {
    id: ex.id,
    name: ex.name,
    muscleGroup,
    equipment: equip,
  };
}

const CANONICAL_BY_ID = new Map<string, CanonicalMeta>(
  EXERCISE_LIBRARY.map((ex) => [ex.id.toLowerCase(), toMeta(ex)]),
);
const CANONICAL_BY_NAME = new Map<string, CanonicalMeta>(
  EXERCISE_LIBRARY.map((ex) => [ex.name.toLowerCase(), toMeta(ex)]),
);

/** Common gym slang & abbreviations mapped to EXERCISE_LIBRARY ids. */
const BUILTIN_GYM_ALIASES: Record<string, string> = {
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

function cleanAliasKey(value: string): string {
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

/** Resolves spoken plate math ("2 plates", "1 plate and a 10") into bar + plates weight. */
function parsePlateMath(
  clause: string,
  unit: WeightUnit,
): { weight: number; ambiguity: string } | null {
  const plateMatch = /(\d+(?:\.\d+)?)\s+plates?(?:\s+(?:and|plus)\s+(?:a\s+)?(\d+(?:\.\d+)?))?/i.exec(clause);
  if (!plateMatch) return null;

  const platesPerSide = parseFloat(plateMatch[1]);
  const extraPerSide = plateMatch[2] ? parseFloat(plateMatch[2]) : 0;
  if (!Number.isFinite(platesPerSide) || platesPerSide <= 0) return null;

  const barWeight = unit === "lbs" ? 45 : 20;
  const plateWeight = unit === "lbs" ? 45 : 20;
  const total = Math.round((barWeight + 2 * (platesPerSide * plateWeight + extraPerSide)) * 10) / 10;

  const extraDesc = extraPerSide > 0 ? ` + 2x${extraPerSide}${unit}` : "";
  return {
    weight: total,
    ambiguity: `Mentioned '${plateMatch[0]}'; assumed ${total}${unit} (${barWeight}${unit} bar + 2x${platesPerSide}x${plateWeight}${unit}${extraDesc}).`,
  };
}

function detectUnit(clause: string, fallback: WeightUnit): WeightUnit {
  if (/\b(lbs?|pounds?)\b/i.test(clause)) return "lbs";
  if (/\b(kg|kilos?|kilograms?)\b/i.test(clause)) return "kg";
  return fallback;
}

function detectRpe(clause: string): number | null {
  const rpeMatch = /(?:rpe|@\s*rpe|at\s+rpe)\s*(\d+(?:\.\d+)?)/i.exec(clause) ?? /@\s*(\d+(?:\.\d+)?)\b/i.exec(clause);
  if (rpeMatch) {
    const val = parseFloat(rpeMatch[1]);
    if (Number.isFinite(val) && val >= 5 && val <= 10) return val;
  }
  const rirMatch = /(\d+(?:\.\d+)?)\s*rir\b/i.exec(clause);
  if (rirMatch) {
    const rir = parseFloat(rirMatch[1]);
    if (Number.isFinite(rir) && rir >= 0 && rir <= 5) return Math.round((10 - rir) * 10) / 10;
  }
  return null;
}

function detectSetType(clause: string): VoiceWorkoutSetType {
  if (/\b(warm\s*-?\s*up|warmup)\b/i.test(clause)) return "warmup";
  if (/\b(drop\s*-?\s*set|dropset)\b/i.test(clause)) return "dropset";
  if (/\b(to\s+failure|failure|amrap)\b/i.test(clause)) return "failure";
  return "working";
}

const PAIN_OR_NOTE_REGEX =
  /\b(felt|clicky|tight|sore|pain|ache|twinge|pinch|stiff|tired|easy|heavy|grinding|grindy|shaky|great|solid|pump|cramp|form|shoulder|elbow|wrist|knee|back|hip|neck|ankle|cut\s+session|cut\s+it\s+short)\b/i;

function extractQualitativeNote(clause: string): string | null {
  // Look for explicit note phrases after a comma, "and", "but", or body part / feeling cue
  const feelingMatch =
    /(?:,\s*|\band\s+|\bbut\s+|\bon\s+the\s+last\s+(?:one|set|rep)\s*,?\s*)([^.;]*\b(?:felt|clicky|tight|sore|pain|ache|twinge|pinch|stiff|tired|easy|heavy|grinding|cramp|shoulder|knee|back|elbow|wrist|hip)\b[^.;]*)/i.exec(
      clause,
    );
  if (feelingMatch?.[1]) {
    const note = feelingMatch[1].trim().replace(/^[,.\s]+|[,.\s]+$/g, "");
    if (note.length >= 4) return capitalizeWord(note);
  }
  if (PAIN_OR_NOTE_REGEX.test(clause) && !/\d+\s*(?:sets?|reps?|kg|lbs?)/i.test(clause)) {
    const trimmed = clause.trim().replace(/^[,.\s]+|[,.\s]+$/g, "");
    if (trimmed.length >= 4) return capitalizeWord(trimmed);
  }
  return null;
}

/** Handles self-corrections inside a clause ("10 reps actually 12", "25kg wait make that 30kg"). */
function applySelfCorrections(clause: string): { cleaned: string; correctionsApplied: string[] } {
  let cleaned = clause;
  const correctionsApplied: string[] = [];

  // 1. "it was 12 reps not 10" / "12 reps instead of 10"
  cleaned = cleaned.replace(
    /\b(?:it\s+was\s+)?(\d+(?:\.\d+)?)\s*(reps?|kg|lbs?|kilos?|pounds?|sets?)\s+(?:not|instead\s+of)\s+\d+(?:\.\d+)?(?:\s*(?:reps?|kg|lbs?|kilos?|pounds?|sets?))?/gi,
    (_m, val: string, unitWord: string) => {
      correctionsApplied.push(`Resolved correction to ${val} ${unitWord}.`);
      return `${val} ${unitWord}`;
    },
  );

  // 2. "(for) 10 (reps), actually (it was) 12 reps" / "25kg wait make that 30kg"
  cleaned = cleaned.replace(
    /(\bfor\s+)?\b\d+(?:\.\d+)?\s*(?:reps?|kg|lbs?|kilos?|pounds?|sets?)?[\s,]+\b(?:actually|wait|no|sorry|i meant|make that)\b(?:\s+it\s+was)?\s+(\d+(?:\.\d+)?)\s*(reps?|kg|lbs?|kilos?|pounds?|sets?)?\b/gi,
    (_m, forPrefix: string | undefined, newVal: string, unitWord: string | undefined) => {
      const unitStr = unitWord ? ` ${unitWord}` : "";
      correctionsApplied.push(`Applied self-correction to ${newVal}${unitStr}.`);
      return `${forPrefix ?? ""}${newVal}${unitStr}`;
    },
  );

  return { cleaned, correctionsApplied };
}

function findMatchedExercisePhrase(
  clause: string,
  aliases?: Record<string, string>,
  recent?: VoiceWorkoutRecentExercise[],
): { matchedPhrase: string; meta: CanonicalMeta } | null {
  const lowerClause = cleanAliasKey(clause);
  if (!lowerClause) return null;

  const candidates: { phrase: string; meta: CanonicalMeta }[] = [];

  if (aliases) {
    for (const [alias, target] of Object.entries(aliases)) {
      const clean = cleanAliasKey(alias);
      if (clean) candidates.push({ phrase: clean, meta: resolveCanonicalExercise(target, { exerciseAliases: aliases, recentExercises: recent }) });
    }
  }

  for (const [alias, id] of Object.entries(BUILTIN_GYM_ALIASES)) {
    const meta = CANONICAL_BY_ID.get(id);
    if (meta) candidates.push({ phrase: alias, meta });
  }

  for (const ex of EXERCISE_LIBRARY) {
    candidates.push({ phrase: cleanAliasKey(ex.name), meta: toMeta(ex) });
  }

  if (recent) {
    for (const rec of recent) {
      candidates.push({
        phrase: cleanAliasKey(rec.name),
        meta: resolveCanonicalExercise(rec.name, { exerciseAliases: aliases, recentExercises: recent }),
      });
    }
  }

  // Longest phrase match wins so "incline db press" beats "db" or "incline"
  candidates.sort((a, b) => b.phrase.length - a.phrase.length);

  for (const cand of candidates) {
    if (cand.phrase.length < 2) continue;
    const escaped = cand.phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`);
    if (regex.test(lowerClause)) {
      return { matchedPhrase: cand.phrase, meta: cand.meta };
    }
  }
  return null;
}

function parseSetsFromClause(
  clause: string,
  unit: WeightUnit,
  recentMatch: VoiceWorkoutRecentExercise | undefined,
  /** No weight said is no weight used, for moves done with the body alone. */
  isBodyweight: boolean,
): { sets: VoiceWorkoutSet[]; ambiguities: string[] } {
  const ambiguities: string[] = [];
  const setType = detectSetType(clause);
  const rpe = detectRpe(clause);

  // Strip RPE/RIR so numbers don't get confused with weight/reps
  let workClause = clause
    .replace(/(?:rpe|@\s*rpe|at\s+rpe)\s*\d+(?:\.\d+)?/gi, " ")
    .replace(/@\s*\d+(?:\.\d+)?/gi, " ")
    .replace(/\d+(?:\.\d+)?\s*rir\b/gi, " ");

  // 1. Check plate math
  let resolvedWeight: number | null = null;
  const plateInfo = parsePlateMath(workClause, unit);
  if (plateInfo) {
    resolvedWeight = plateInfo.weight;
    ambiguities.push(plateInfo.ambiguity);
    workClause = workClause.replace(/\d+(?:\.\d+)?\s+plates?(?:\s+(?:and|plus)\s+(?:a\s+)?\d+(?:\.\d+)?)?/gi, " ");
  }

  // 2. Check relative weight ("same weight as last week", "up 2.5 from last time")
  if (resolvedWeight === null && /\b(same\s+(?:weight|as\s+last)|same\s+load|last\s+(?:week|time|session))\b/i.test(workClause)) {
    const upMatch = /\b(?:up|added|plus|\+)\s*(\d+(?:\.\d+)?)/i.exec(workClause);
    const downMatch = /\b(?:down|minus|-)\s*(\d+(?:\.\d+)?)/i.exec(workClause);
    if (recentMatch?.last_weight_kg && recentMatch.last_weight_kg > 0) {
      const base =
        unit === "lbs" ? round1(kgToLbs(recentMatch.last_weight_kg)) : recentMatch.last_weight_kg;
      const delta = upMatch ? parseFloat(upMatch[1]) : downMatch ? -parseFloat(downMatch[1]) : 0;
      resolvedWeight = Math.max(0, round1(base + delta));
      ambiguities.push(
        `Resolved relative weight reference using previous ${recentMatch.name} session (${resolvedWeight}${unit}).`,
      );
    } else {
      ambiguities.push("Referenced previous weight, but no prior logged weight was found.");
    }
  }

  // 3. Explicit "N sets of ... at W for R" / "NxR at W" / "W x R"
  let numSets = 1;
  const setsMatch = /\b(\d+)\s+sets?\b/i.exec(workClause);
  if (setsMatch) {
    numSets = Math.min(12, Math.max(1, parseInt(setsMatch[1], 10)));
    workClause = workClause.replace(setsMatch[0], " ");
  }

  // "3x10 at 25" or "3 x 10 @ 25"
  const nxrMatch = /\b(\d+)\s*[x×]\s*(\d+)\b/i.exec(workClause);
  let repsList: number[] = [];
  if (nxrMatch && !setsMatch) {
    const first = parseInt(nxrMatch[1], 10);
    const second = parseInt(nxrMatch[2], 10);
    // Distinguish "3x10 at 25" (3 sets of 10) vs "25x10" (25kg x 10 reps)
    if (first <= 8 && /\b(at|with|for)\s+\d+/i.test(workClause)) {
      numSets = first;
      repsList = Array<number>(numSets).fill(second);
    } else {
      resolvedWeight = resolvedWeight ?? first;
      repsList = [second];
    }
    workClause = workClause.replace(nxrMatch[0], " ");
  }

  // Extract explicit weight ("at 25", "25kg", "25s", "25 lbs")
  if (resolvedWeight === null) {
    const weightWithUnit = /\b(\d+(?:\.\d+)?)\s*(?:kg|lbs?|kilos?|pounds?|s)\b/i.exec(workClause);
    if (weightWithUnit) {
      resolvedWeight = parseFloat(weightWithUnit[1]);
      workClause = workClause.replace(weightWithUnit[0], " ");
    } else {
      const atWeight = /\b(?:at|with)\s+(\d+(?:\.\d+)?)\b/i.exec(workClause);
      if (atWeight) {
        resolvedWeight = parseFloat(atWeight[1]);
        workClause = workClause.replace(atWeight[0], " ");
      }
    }
  }

  // Extract explicit reps ("for 10, 10, 8" or "for 10 reps" or "12 reps")
  if (repsList.length === 0) {
    const multiReps = /\bfor\s+(\d+(?:\s*,\s*\d+)+)\b/i.exec(workClause);
    if (multiReps) {
      repsList = multiReps[1]
        .split(",")
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0);
      numSets = repsList.length;
    } else {
      const repsMatch = /\bfor\s+(\d+)\s*(?:reps?)?\b/i.exec(workClause) ?? /\b(\d+)\s+reps?\b/i.exec(workClause);
      if (repsMatch) {
        const repsVal = parseInt(repsMatch[1], 10);
        if (Number.isFinite(repsVal) && repsVal > 0) {
          repsList = Array<number>(numSets).fill(repsVal);
        }
        workClause = workClause.replace(repsMatch[0], " ");
      }
    }
  }

  // Positional shorthand fallback: e.g. "25, 10, 8" or "25 10"
  if (resolvedWeight === null || repsList.length === 0) {
    const bareNums = [...workClause.matchAll(/\b(\d+(?:\.\d+)?)\b/g)]
      .map((m) => parseFloat(m[1]))
      .filter((n) => Number.isFinite(n) && n > 0);

    if (resolvedWeight === null && bareNums.length >= 2) {
      resolvedWeight = bareNums[0];
      if (repsList.length === 0) {
        const repCandidate = Math.round(bareNums[1]);
        repsList = Array<number>(numSets).fill(repCandidate);
        if (bareNums.length >= 3 && rpe === null && bareNums[2] >= 5 && bareNums[2] <= 10 && bareNums.length === 3) {
          // 3 numbers like "25, 10, 8" could be weight, reps, RPE OR weight, reps1, reps2; keep conservative and flag ambiguity
          ambiguities.push(`Interpreted '${bareNums.join(", ")}' as ${resolvedWeight}${unit} × ${repCandidate} reps.`);
        }
      }
    } else if (resolvedWeight !== null && repsList.length === 0 && bareNums.length >= 1) {
      repsList = Array<number>(numSets).fill(Math.round(bareNums[0]));
    } else if (resolvedWeight === null && bareNums.length === 1) {
      // Single number with bodyweight or ambiguous unit
      repsList = Array<number>(numSets).fill(Math.round(bareNums[0]));
      resolvedWeight = 0;
      if (!isBodyweight) ambiguities.push("You didn't say a weight, so it's saved without one.");
    }
  }

  if (resolvedWeight === null) {
    resolvedWeight = recentMatch?.last_weight_kg && !isBodyweight
      ? unit === "lbs"
        ? round1(kgToLbs(recentMatch.last_weight_kg))
        : recentMatch.last_weight_kg
      : 0;
    if (resolvedWeight > 0) {
      ambiguities.push(`You didn't say a weight, so it's ${resolvedWeight} ${unit} like last time.`);
    } else if (!isBodyweight) {
      ambiguities.push("You didn't say a weight, so it's saved without one.");
    }
  }

  if (repsList.length === 0) {
    const fallbackReps = recentMatch?.last_reps ?? 10;
    repsList = Array<number>(numSets).fill(fallbackReps);
    ambiguities.push(`You didn't say the reps, so it's ${fallbackReps}.`);
  }

  const sets: VoiceWorkoutSet[] = repsList.map((reps, idx) => ({
    set_number: idx + 1,
    set_type: setType,
    weight: resolvedWeight,
    unit,
    reps,
    rpe,
    notes: null,
  }));

  return { sets, ambiguities };
}

/**
 * Deterministic parser for messy post-workout voice transcripts.
 * Works completely offline and matches the server's structured output schema.
 */
function scoreParsedWorkoutResponse(response: VoiceWorkoutParseResponse): number {
  const recognizedExercises = response.exercises.filter((ex) => Boolean(ex.exercise_id)).length;
  const totalSets = response.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  const numericSets = response.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.reps > 0 || s.weight > 0).length,
    0,
  );
  return recognizedExercises * 10 + numericSets * 3 + totalSets - response.ambiguities.length;
}

export function parseVoiceWorkoutTranscript(request: VoiceWorkoutParseRequest): VoiceWorkoutParseResponse {
  const primary = parseSingleVoiceWorkoutTranscript(request);
  const alternatives = (request.alternatives ?? []).filter((alt) => {
    const trimmed = alt.trim();
    return trimmed.length > 0 && trimmed.toLowerCase() !== request.transcript.trim().toLowerCase();
  });
  if (alternatives.length === 0) {
    return primary;
  }

  let best = primary;
  let bestScore = scoreParsedWorkoutResponse(primary);
  for (const alternative of alternatives) {
    const candidate = parseSingleVoiceWorkoutTranscript({
      ...request,
      transcript: alternative,
      alternatives: undefined,
    });
    const candidateScore = scoreParsedWorkoutResponse(candidate);
    if (candidateScore > bestScore) {
      best = candidate;
      bestScore = candidateScore;
    }
  }
  return best;
}

function parseSingleVoiceWorkoutTranscript(request: VoiceWorkoutParseRequest): VoiceWorkoutParseResponse {
  const workoutDate = request.workout_date ?? new Date().toISOString().slice(0, 10);
  const raw = cleanWorkoutSpeechText(request.transcript.trim());
  const ambiguities: string[] = [];
  const overallNotesParts: string[] = [];

  if (!raw) {
    return {
      workout_date: workoutDate,
      overall_notes: null,
      exercises: [],
      ambiguities: ["Transcript was empty."],
      generatedByModel: false,
    };
  }

  // Split into clauses on sentence boundaries, semicolons, "then", "after that", "next"
  const clauses = raw
    .split(/(?:[.!?\n;]+|\b(?:then|after that|next|followed by|also did|also)\b)/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const exercises: VoiceWorkoutExercise[] = [];
  let lastExercise: VoiceWorkoutExercise | null = null;

  for (const rawClause of clauses) {
    const { cleaned, correctionsApplied } = applySelfCorrections(rawClause);
    const clause = cleaned.trim();
    if (!clause) continue;

    // Session-level meta note (e.g. "Felt tired today, cut session 10 mins short.")
    const matched = findMatchedExercisePhrase(clause, request.exercise_aliases, request.recent_exercises);
    const hasNumbersOrPlate = /\d+|\bplates?\b|\bsame\s+weight\b/i.test(clause);

    if (!matched && !hasNumbersOrPlate) {
      const note = extractQualitativeNote(clause) ?? capitalizeWord(clause);
      if (
        lastExercise &&
        /\b(last\s+(?:one|set)|shoulder|knee|elbow|wrist|back|hip|neck|ankle|clicky|tight|pain|twinge|pinch|sore)\b/i.test(
          clause,
        )
      ) {
        const lastSet = lastExercise.sets.at(-1);
        if (lastSet) {
          lastSet.notes = lastSet.notes ? `${lastSet.notes}; ${note}` : note;
          continue;
        }
      }
      overallNotesParts.push(note);
      continue;
    }

    const unit = detectUnit(clause, request.preferred_unit);
    const recentMatch = matched
      ? request.recent_exercises?.find(
          (r) =>
            cleanAliasKey(r.name) === cleanAliasKey(matched.meta.name) ||
            (r.exercise_id && r.exercise_id === matched.meta.id),
        )
      : undefined;

    const { sets, ambiguities: setAmbiguities } = parseSetsFromClause(
      clause,
      unit,
      recentMatch,
      matched?.meta.equipment.toLowerCase() === "bodyweight",
    );
    const note = extractQualitativeNote(clause);
    if (note && sets.length > 0) {
      if (/\blast\s+(?:one|set)\b/i.test(clause)) {
        sets[sets.length - 1].notes = note;
      } else {
        sets[sets.length - 1].notes = note;
      }
    }

    ambiguities.push(...correctionsApplied, ...setAmbiguities);

    if (matched) {
      // Merge into same exercise if already logged sequentially (e.g. "warmup set ... then 3 working sets ...")
      const existing = exercises.find((e) => e.normalized_name === matched.meta.name);
      if (existing) {
        const offset = existing.sets.length;
        for (const s of sets) {
          existing.sets.push({ ...s, set_number: offset + s.set_number });
        }
        lastExercise = existing;
      } else {
        const newEx: VoiceWorkoutExercise = {
          raw_name: matched.matchedPhrase,
          normalized_name: matched.meta.name,
          exercise_id: matched.meta.id,
          muscle_group: matched.meta.muscleGroup,
          equipment: matched.meta.equipment,
          sets,
        };
        exercises.push(newEx);
        lastExercise = newEx;
      }
    } else if (lastExercise) {
      // Continuation sets without repeating the exercise name (e.g. "then 3 working sets at 25 for 10")
      const offset = lastExercise.sets.length;
      for (const s of sets) {
        lastExercise.sets.push({ ...s, set_number: offset + s.set_number });
      }
    } else {
      // Could not identify an exercise name — keep as Custom Exercise and flag ambiguity
      const guessRaw = clause.replace(/\d+.*$/, "").trim() || "Unknown Exercise";
      const resolved = resolveCanonicalExercise(guessRaw, {
        exerciseAliases: request.exercise_aliases,
        recentExercises: request.recent_exercises,
      });
      ambiguities.push(`Could not match exercise in "${clause}" confidently; verify exercise name.`);
      const fallbackEx: VoiceWorkoutExercise = {
        raw_name: guessRaw,
        normalized_name: resolved.name,
        exercise_id: resolved.id,
        muscle_group: resolved.muscleGroup,
        equipment: resolved.equipment,
        sets,
      };
      exercises.push(fallbackEx);
      lastExercise = fallbackEx;
    }
  }

  // Infer a clean workout title from muscle groups
  const groups = [...new Set(exercises.map((e) => e.muscle_group).filter((g): g is string => Boolean(g) && g !== "Other"))];
  const workoutTitle =
    groups.length === 0
      ? "Voice Workout"
      : groups.length <= 2
        ? `${groups.join(" & ")} Session`
        : `${groups.slice(0, 2).join(" & ")} +${groups.length - 2}`;

  return {
    workout_date: workoutDate,
    workout_title: workoutTitle,
    overall_notes: overallNotesParts.length > 0 ? overallNotesParts.join(". ") : null,
    exercises,
    ambiguities: [...new Set(ambiguities)],
    generatedByModel: false,
  };
}

export type LiveShorthandResult = {
  exerciseName?: string;
  exerciseId?: string;
  muscleGroup?: string;
  equipment?: string;
  weight: number;
  unit: WeightUnit;
  reps: number;
  rpe?: number;
  setType: VoiceWorkoutSetType;
  notes?: string;
};

/**
 * Phase 2 Live "AirPods-First" 3-4 word shorthand parser.
 * Understands phrases like:
 * - "incline, 25, 10, 8" -> Incline Dumbbell Press, 25kg, 10 reps, RPE 8
 * - "bench 80 5" -> Barbell Bench Press, 80kg, 5 reps
 * - "25 for 10 RPE 8" -> uses active exercise
 * - "same weight, 10 reps" -> uses active exercise's last weight
 */
export function parseLiveSetShorthand(
  transcript: string,
  options: {
    preferredUnit: WeightUnit;
    activeExerciseName?: string;
    activeLastWeightInUnit?: number;
    exerciseAliases?: Record<string, string>;
  },
): LiveShorthandResult | null {
  const raw = cleanWorkoutSpeechText(transcript.trim());
  if (!raw) return null;

  const { cleaned } = applySelfCorrections(raw);
  const matched = findMatchedExercisePhrase(cleaned, options.exerciseAliases);
  const unit = detectUnit(cleaned, options.preferredUnit);
  const setType = detectSetType(cleaned);
  let rpe = detectRpe(cleaned) ?? undefined;

  let work = cleaned
    .replace(/(?:rpe|@\s*rpe|at\s+rpe)\s*\d+(?:\.\d+)?/gi, " ")
    .replace(/@\s*\d+(?:\.\d+)?/gi, " ")
    .replace(/\d+(?:\.\d+)?\s*rir\b/gi, " ");
  if (matched) {
    work = work.replace(new RegExp(matched.matchedPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " ");
  }

  let weight: number | undefined;
  const plateInfo = parsePlateMath(work, unit);
  if (plateInfo) {
    weight = plateInfo.weight;
    work = work.replace(/\d+(?:\.\d+)?\s+plates?(?:\s+(?:and|plus)\s+(?:a\s+)?\d+(?:\.\d+)?)?/gi, " ");
  } else if (/\b(same\s+(?:weight|load)|same)\b/i.test(work) && options.activeLastWeightInUnit !== undefined) {
    weight = options.activeLastWeightInUnit;
  }

  const nums = [...work.matchAll(/\b(\d+(?:\.\d+)?)\b/g)].map((m) => parseFloat(m[1]));

  let reps: number | undefined;
  const explicitReps = /\bfor\s+(\d+)\b/i.exec(work) ?? /\b(\d+)\s*reps?\b/i.exec(work);
  if (explicitReps) {
    reps = parseInt(explicitReps[1], 10);
  }

  if (weight === undefined && nums.length >= 2) {
    weight = nums[0];
    reps = reps ?? Math.round(nums[1]);
    if (rpe === undefined && nums.length >= 3 && nums[2] >= 5 && nums[2] <= 10) {
      rpe = nums[2];
    }
  } else if (weight !== undefined && reps === undefined && nums.length >= 1) {
    reps = Math.round(nums[0]);
  } else if (weight === undefined && nums.length === 1) {
    // e.g. "10 reps" -> use last weight if available
    if (options.activeLastWeightInUnit !== undefined && options.activeLastWeightInUnit > 0) {
      weight = options.activeLastWeightInUnit;
      reps = Math.round(nums[0]);
    } else {
      return null;
    }
  }

  if (weight === undefined || reps === undefined || reps <= 0) {
    return null;
  }

  const notes = extractQualitativeNote(cleaned) ?? undefined;

  return {
    ...(matched
      ? {
          exerciseName: matched.meta.name,
          exerciseId: matched.meta.id,
          muscleGroup: matched.meta.muscleGroup,
          equipment: matched.meta.equipment,
        }
      : options.activeExerciseName
        ? { exerciseName: options.activeExerciseName }
        : {}),
    weight,
    unit,
    reps,
    ...(rpe !== undefined ? { rpe } : {}),
    setType,
    ...(notes ? { notes } : {}),
  };
}
