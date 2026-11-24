import { z } from "zod";

export const BodyweightSchema = z
  .object({
    id: z.uuid(),
    date: z.coerce.date(),
    bodyweight: z.number().positive(),
    /** Absent on old logs: the unit in use then. */
    unit: z.enum(["kg", "lbs"]).optional(),
  })
  .strict();

export type BodyweightLog = z.infer<typeof BodyweightSchema>;
