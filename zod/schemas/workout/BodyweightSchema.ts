import { z } from "zod";

export const BodyweightSchema = z
  .object({
    id: z.uuid(),
    date: z.coerce.date(),
    bodyweight: z.number().positive(),
  })
  .strict();

export type BodyweightLog = z.infer<typeof BodyweightSchema>;
