import type { ActivityLevel, DailyMovement } from "@/shared/domain";
import type { Pace } from "@/lib/nutrition/bodyProjection";

/** Each activity level's name, its meaning, and how it finishes "if you …". */
export const ACTIVITY_COPY: Record<ActivityLevel, { label: string; desc: string; habit: string }> = {
  sedentary: { label: "Not at all", desc: "No regular exercise", habit: "skip regular exercise" },
  lightly_active: { label: "A little", desc: "Exercise 1–2 days a week", habit: "exercise 1–2 days a week" },
  moderately_active: { label: "Regularly", desc: "Exercise 3–5 days a week", habit: "exercise 3–5 days a week" },
  very_active: {
    label: "A lot",
    desc: "Hard exercise or sport 6+ days a week",
    habit: "do hard exercise or sport 6+ days a week",
  },
};

export const DAILY_MOVEMENT_COPY: Record<DailyMovement, { label: string; desc: string }> = {
  desk: {
    label: "Mostly sitting",
    desc: "Desk job, studies or driving; little walking",
  },
  walking: {
    label: "Some walking",
    desc: "Sitting job, but I walk or commute on foot every day",
  },
  on_feet: {
    label: "On my feet all day",
    desc: "Shop, teaching, nursing, or busy housework",
  },
  manual: {
    label: "Physical work",
    desc: "Labour, farming, construction, or deliveries on foot",
  },
};

export const PACE_LABELS: Record<Pace, string> = {
  slow: "Relaxed",
  standard: "Steady",
  fast: "All in",
};
