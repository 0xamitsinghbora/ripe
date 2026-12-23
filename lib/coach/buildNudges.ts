import type { Href } from "expo-router";
import { WEEK_MS } from "@/shared/math";

export type CoachNudgeKind = "prep" | "meal" | "log" | "protein" | "water" | "weigh" | "period";

export type CoachNudge = {
  /** Stable for the day, so a dismissed one stays dismissed. */
  id: string;
  kind: CoachNudgeKind;
  title: string;
  body: string;
  /** Where its button goes, or a question it asks the coach. */
  action?: { label: string; href: Href } | { label: string; ask: string };
};

/** What the nudges need, read from the phone. */
export type NudgeFacts = {
  hour: number;
  prepTonight: string[];
  next?: { slot: string; name: string; day: string; index: number };
  loggedCount: number;
  protein?: { eaten: number; target: number };
  water: { ml: number; targetMl: number; text: string; targetText: string };
  /** Last weigh-in, ms; undefined if never. */
  weighedAt?: number;
  /** When onboarding/phase started, ms; avoids nagging for a weigh-in on Day 1. */
  startedAt?: number;
  /** Active period day (1-3) when period tracking is on. */
  periodDay?: number;
  /** Whether the user allows lighter period workout suggestions (default true). */
  offersLighterWorkouts?: boolean;
  /** True during period/PMS water window when "Hide weight jumps" is on. */
  hidesWeighIn?: boolean;
  now: number;
};

/**
 * The coach's notes for right now, most useful first. Pure, so the rules can
 * be tested: prep for tomorrow from 4 PM, the next planned meal, an empty log
 * by 11, protein behind by 5 PM, water behind by 2 PM, a weigh-in older than
 * a week.
 */
export function buildCoachNudges(f: NudgeFacts): CoachNudge[] {
  const nudges: CoachNudge[] = [];
  if (f.prepTonight.length && f.hour >= 16) {
    nudges.push({
      id: "prep",
      kind: "prep",
      title: "Prep for tomorrow",
      body: f.prepTonight.join(" · "),
      action: { label: "See prep", href: "/app/(mealPlan)/prep" as Href },
    });
  }
  if (f.loggedCount === 0 && f.hour >= 11) {
    nudges.push({
      id: "log",
      kind: "log",
      title: "Nothing logged yet",
      body: "Log what you've eaten so I can shape the rest of your day.",
      action: { label: "Log", href: "/app/(add)/manual-meal" as Href },
    });
  }
  if (f.next) {
    nudges.push({
      id: `meal:${f.next.slot}`,
      kind: "meal",
      title: `${f.next.slot} is next`,
      body: f.next.name,
      action: {
        label: "Recipe",
        href: { pathname: "/app/(mealPlan)/recipe", params: { day: f.next.day, index: String(f.next.index) } } as unknown as Href,
      },
    });
  }
  if (f.protein && f.protein.target > 0 && f.hour >= 17 && f.protein.eaten < f.protein.target * 0.6) {
    const short = Math.round(f.protein.target - f.protein.eaten);
    nudges.push({
      id: "protein",
      kind: "protein",
      title: "Protein is behind",
      body: `${Math.round(f.protein.eaten)} of ${Math.round(f.protein.target)} g so far today.`,
      action: {
        label: "Ask how",
        ask: `I'm ${short} g short on protein today. How do I close it with what's left in my plan?`,
      },
    });
  }
  if (f.water.targetMl > 0 && f.hour >= 14 && f.water.ml < f.water.targetMl * 0.4) {
    nudges.push({
      id: "water",
      kind: "water",
      title: "Drink some water",
      body: `${f.water.text} of ${f.water.targetText} so far.`,
      action: { label: "Log water", href: "/app/(tabs)" as Href },
    });
  }
  if (f.periodDay !== undefined && f.periodDay >= 1 && f.periodDay <= 3) {
    nudges.push({
      id: "period",
      kind: "period",
      title: `Period · Day ${f.periodDay}`,
      body:
        f.offersLighterWorkouts === false
          ? "Stay hydrated and take it gently today."
          : "Stay hydrated and take it gently. Train has a lighter session ready if you want it.",
      action: { label: "Cycle", href: "/app/(settings)/cycle" as Href },
    });
  }
  const lastWeightAt = f.weighedAt ?? f.startedAt;
  if (!f.hidesWeighIn && (lastWeightAt === undefined || f.now - lastWeightAt > WEEK_MS)) {
    nudges.push({
      id: "weigh",
      kind: "weigh",
      title: "Time to weigh in",
      body: "A weekly weigh-in keeps your targets honest.",
      action: { label: "Log weight", href: "/app/(home)/progress" as Href },
    });
  }
  return nudges;
}
