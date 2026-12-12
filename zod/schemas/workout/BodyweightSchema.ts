import { z } from "zod";

export const BodyweightSchema = z
  .object({
    id: z.uuid(),
    date: z.coerce.date(),
    bodyweight: z.number().positive(),
    unit: z.enum(["kg", "lbs"]).optional(),
  })
  .strict();

export type BodyweightLog = z.infer<typeof BodyweightSchema>;
