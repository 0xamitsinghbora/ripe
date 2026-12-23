/**
 * Deterministic Voice-First Gym Logger parser & gym-slang normalizer.
 *
 * Powers:
 * 1. Offline / fallback parsing when the network or Gemini is unavailable.
 * 2. Canonical exercise normalization & alias matching shared by server and client.
 * 3. Phase 2 live "AirPods-First" 3-4 word shorthand set parsing.
 */

import { escapeRegex } from "../math";
import type {
  VoiceWorkoutExercise,
  VoiceWorkoutParseRequest,
  VoiceWorkoutParseResponse,
  VoiceWorkoutSetType,
} from "../api";
import type { WeightUnit } from "../domain";
import { cleanWorkoutSpeechText } from "./sttCleanup";
import {
  capitalizeWord,
  cleanAliasKey,
  resolveCanonicalExercise,
} from "./voiceWorkoutAliases";
import {
  applySelfCorrections,
  detectRpe,
  detectSetType,
  detectUnit,
  extractQualitativeNote,
  findMatchedExercisePhrase,
  parsePlateMath,
  parseSetsFromClause,
  stripRpeAndRir,
} from "./voiceWorkoutClauses";

export { resolveCanonicalExercise };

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
      sets[sets.length - 1].notes = note;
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

  let work = stripRpeAndRir(cleaned);
  if (matched) {
    work = work.replace(new RegExp(escapeRegex(matched.matchedPhrase), "i"), " ");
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

