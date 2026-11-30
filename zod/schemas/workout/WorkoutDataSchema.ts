import { z } from "zod";
import { BodyweightSchema } from "./BodyweightSchema";
import { ExerciseSchema } from "./ExerciseSchema";
import { LiftLogSchema } from "./LiftLogSchema";

/**
 * Everything the workout tracker persists. Stored under its own MMKV key so it
 * stays independent of the meal/profile stores in lib/db.
 *
 * `hasCompletedOnboarding` from the standalone app is intentionally dropped:
 * Ripe owns onboarding.
 */
export const WorkoutDataSchema = z
  .object({
    exercises: z.record(z.string(), ExerciseSchema).default({}),
    liftLogs: z.array(LiftLogSchema).default([]),
    bodyweightLogs: z.array(BodyweightSchema).default([]),
  })
  .strict()
  .default({
    exercises: {},
    liftLogs: [],
    bodyweightLogs: [],
  });

export type WorkoutData = z.infer<typeof WorkoutDataSchema>;
