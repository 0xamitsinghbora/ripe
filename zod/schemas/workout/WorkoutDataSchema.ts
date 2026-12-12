import { z } from "zod";
import { BodyweightSchema } from "./BodyweightSchema";
import { ExerciseSchema } from "./ExerciseSchema";
import { LiftLogSchema } from "./LiftLogSchema";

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
