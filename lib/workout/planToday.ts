import { isSameDay } from "date-fns";
import type { WorkoutPlan } from "@/shared/plans";

/**
 * A session started from plan day N carries this routine id, so the plan can
 * tell which day was trained last and which one is up today.
 */
export const PLAN_ROUTINE_PREFIX = "plan-day-";

/**
 * Today's session from the plan: the day after the last one trained from it,
 * or that same day when it was trained today (so it reads "done", not "next").
 * Shared by the Workout tab's plan card and Today's workout line.
 *
 * With picked weekdays (`plan.weekdays`), the other days are rest: `rest`
 * is true and `index` is the session up next, unless one was trained today.
 */
export function planToday(
  plan: Pick<WorkoutPlan, "days" | "createdAt" | "weekdays"> | null | undefined,
  history: readonly { routineId?: string; startTime: number }[],
  now = Date.now(),
): { index: number; done: boolean; rest?: true } {
  const count = plan?.days.length ?? 0;
  if (count === 0) return { index: 0, done: false };
  const next = nextInTurn(plan, count, history, now);
  const weekdays = plan?.weekdays;
  if (!next.done && weekdays && weekdays.length > 0 && !weekdays.includes(new Date(now).getDay())) {
    return { ...next, rest: true };
  }
  return next;
}

function nextInTurn(
  plan: Pick<WorkoutPlan, "createdAt"> | null | undefined,
  count: number,
  history: readonly { routineId?: string; startTime: number }[],
  now: number,
): { index: number; done: boolean } {
  let latest: { index: number; at: number } | null = null;
  for (const s of history) {
    if (!s.routineId?.startsWith(PLAN_ROUTINE_PREFIX)) continue;
    if (plan?.createdAt && s.startTime < plan.createdAt) continue;
    const index = Number(s.routineId.slice(PLAN_ROUTINE_PREFIX.length));
    if (!Number.isInteger(index) || index < 0 || index >= count) continue;
    if (!latest || s.startTime > latest.at) latest = { index, at: s.startTime };
  }
  if (!latest) return { index: 0, done: false };
  if (isSameDay(latest.at, now)) return { index: latest.index, done: true };
  return { index: (latest.index + 1) % count, done: false };
}
