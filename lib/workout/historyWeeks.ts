import { differenceInCalendarWeeks, endOfWeek, isSameMonth, isSameYear, startOfWeek, type Day } from "date-fns";
import type { WorkoutSession } from "./sessionTypes";

export type HistoryWeek = { key: string; label: string; sessions: WorkoutSession[] };

const monthOf = (date: Date) => date.toLocaleDateString(undefined, { month: "short" });

/** "8 to 14 Dec", "29 Dec to 4 Jan", with the year once it isn't this one. */
function weekRange(first: Date, last: Date, now: Date): string {
  const start = isSameMonth(first, last) ? String(first.getDate()) : `${first.getDate()} ${monthOf(first)}`;
  const year = isSameYear(last, now) ? "" : ` ${last.getFullYear()}`;
  return `${start} to ${last.getDate()} ${monthOf(last)}${year}`;
}

/** Workouts grouped by week, newest first. */
export function historyWeeks(history: readonly WorkoutSession[], now: number, weekStartsOn: number): HistoryWeek[] {
  const options = { weekStartsOn: weekStartsOn as Day };
  const weeks = new Map<string, HistoryWeek>();
  for (const session of [...history].sort((a, b) => b.startTime - a.startTime)) {
    const first = startOfWeek(session.startTime, options);
    const key = String(first.getTime());
    let week = weeks.get(key);
    if (!week) {
      const ago = differenceInCalendarWeeks(now, first, options);
      const label =
        ago <= 0 ? "This week" : ago === 1 ? "Last week" : weekRange(first, endOfWeek(first, options), new Date(now));
      week = { key, label, sessions: [] };
      weeks.set(key, week);
    }
    week.sessions.push(session);
  }
  return [...weeks.values()];
}

/** "46 min", "8 h 20", "2 h". */
export function durationText(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${String(rest).padStart(2, "0")}`;
}

/** This month's workouts and the time they took. */
export function monthTotals(history: readonly WorkoutSession[], now: number): { count: number; seconds: number } {
  const month = history.filter((s) => isSameMonth(s.startTime, now));
  return { count: month.length, seconds: month.reduce((sum, s) => sum + s.durationSeconds, 0) };
}
