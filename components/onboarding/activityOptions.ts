import type { ActivityLevel, DailyMovement } from "@/shared/domain";
import type { Pace } from "@/shared/nutrition/bodyProjection";

/** Each activity level's name, its meaning, and how it finishes "if you …". */
export const ACTIVITY_COPY: Record<ActivityLevel, { label: string; desc: string; habit: string }> = {
  sedentary: { label: "Not at the moment", desc: "That is a fine place to start", habit: "skip regular exercise" },
  lightly_active: { label: "Once or twice a week", desc: "A class, a game, a run", habit: "exercise once or twice a week" },
  moderately_active: {
    label: "3 or 4 times a week",
    desc: "Regular gym or sport",
    habit: "exercise 3 or 4 times a week",
  },
  very_active: {
    label: "5 or more times a week",
    desc: "Training most days",
    habit: "train 5 or more times a week",
  },
};

export const DAILY_MOVEMENT_COPY: Record<DailyMovement, { label: string; desc: string }> = {
  desk: { label: "Mostly sitting", desc: "Desk job, under 5,000 steps" },
  walking: { label: "On my feet a bit", desc: "Some walking, 5,000 to 8,000" },
  on_feet: { label: "On my feet a lot", desc: "Retail, teaching, 8,000 to 12,000" },
  manual: { label: "Physical work", desc: "Lifting, building, farm work" },
};

export const PACE_LABELS: Record<Pace, string> = {
  slow: "Gentle",
  standard: "Steady",
  fast: "Faster",
};
