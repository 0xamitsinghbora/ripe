/**
 * Clause-level extraction helpers for voice workout transcripts: plate math,
 * unit/set-type/RPE detection, self-corrections, exercise phrase matching, and
 * set parsing.
 */

import { escapeRegex, kgToLbs, round1 } from "../math";
import type { VoiceWorkoutRecentExercise, VoiceWorkoutSet, VoiceWorkoutSetType } from "../api";
import type { WeightUnit } from "../domain";
import { EXERCISE_LIBRARY } from "./exerciseLibrary";
import {
  BUILTIN_GYM_ALIASES,
  CANONICAL_BY_ID,
  capitalizeWord,
  cleanAliasKey,
  resolveCanonicalExercise,
  toMeta,
  type CanonicalMeta,
} from "./voiceWorkoutAliases";

export function parsePlateMath(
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

export function detectUnit(clause: string, fallback: WeightUnit): WeightUnit {
  if (/\b(lbs?|pounds?)\b/i.test(clause)) return "lbs";
  if (/\b(kg|kilos?|kilograms?)\b/i.test(clause)) return "kg";
  return fallback;
}

export function detectRpe(clause: string): number | null {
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

export function detectSetType(clause: string): VoiceWorkoutSetType {
  if (/\b(warm\s*-?\s*up|warmup)\b/i.test(clause)) return "warmup";
  if (/\b(drop\s*-?\s*set|dropset)\b/i.test(clause)) return "dropset";
  if (/\b(to\s+failure|failure|amrap)\b/i.test(clause)) return "failure";
  return "working";
}

const PAIN_OR_NOTE_REGEX =
  /\b(felt|clicky|tight|sore|pain|ache|twinge|pinch|stiff|tired|easy|heavy|grinding|grindy|shaky|great|solid|pump|cramp|form|shoulder|elbow|wrist|knee|back|hip|neck|ankle|cut\s+session|cut\s+it\s+short)\b/i;

export function extractQualitativeNote(clause: string): string | null {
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
export function applySelfCorrections(clause: string): { cleaned: string; correctionsApplied: string[] } {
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

export function findMatchedExercisePhrase(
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
    const escaped = escapeRegex(cand.phrase);
    const regex = new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`);
    if (regex.test(lowerClause)) {
      return { matchedPhrase: cand.phrase, meta: cand.meta };
    }
  }
  return null;
}

/** Strip RPE/RIR tokens so their numbers don't get confused with weight or reps. */
export function stripRpeAndRir(text: string): string {
  return text
    .replace(/(?:rpe|@\s*rpe|at\s+rpe)\s*\d+(?:\.\d+)?/gi, " ")
    .replace(/@\s*\d+(?:\.\d+)?/gi, " ")
    .replace(/\d+(?:\.\d+)?\s*rir\b/gi, " ");
}

export function parseSetsFromClause(
  clause: string,
  unit: WeightUnit,
  recentMatch: VoiceWorkoutRecentExercise | undefined,
  /** No weight said is no weight used, for moves done with the body alone. */
  isBodyweight: boolean,
): { sets: VoiceWorkoutSet[]; ambiguities: string[] } {
  const ambiguities: string[] = [];
  const setType = detectSetType(clause);
  const rpe = detectRpe(clause);

  let workClause = stripRpeAndRir(clause);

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
