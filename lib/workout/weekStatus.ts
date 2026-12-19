import { addDays, isSameDay, startOfWeek, type Day } from "date-fns";

/** `free`: a day with nothing planned because no training days were picked. */
export type DayStatus = "done" | "today" | "plan" | "rest" | "free";

export type WeekDay = { weekday: number; status: DayStatus; isToday: boolean };

/**
 * The week's seven days for the Train tab. A day with a workout logged is
 * done, whatever was planned. A planned day that passed without one reads
 * as rest: nothing scolds.
 */
export function weekStatus(
  weekdays: readonly number[] | undefined,
  history: readonly { startTime: number }[],
  now: number,
  weekStartsOn: number,
): WeekDay[] {
  const first = startOfWeek(now, { weekStartsOn: weekStartsOn as Day });
  const picked = weekdays && weekdays.length > 0 ? weekdays : undefined;
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(first, i);
    const weekday = date.getDay();
    const isToday = isSameDay(date, now);
    const isPlanned = picked?.includes(weekday) ?? false;
    const status: DayStatus = history.some((s) => isSameDay(s.startTime, date))
      ? "done"
      : isToday
        ? picked && !isPlanned
          ? "rest"
          : "today"
        : !picked
          ? "free"
          : isPlanned && date.getTime() > now
            ? "plan"
            : "rest";
    return { weekday, status, isToday };
  });
}

/**
 * The weekdays the next sessions fall on, in order: today when it's still to
 * do, then the following training days. Empty without picked days.
 */
export function upcomingWeekdays(
  weekdays: readonly number[] | undefined,
  today: { done: boolean; rest?: boolean },
  now: number,
  count: number,
): number[] {
  if (!weekdays || weekdays.length === 0) return [];
  const start = new Date(now).getDay();
  const days: number[] = [];
  for (let offset = today.done || today.rest ? 1 : 0; days.length < count; offset++) {
    const day = (start + offset) % 7;
    if (weekdays.includes(day)) days.push(day);
  }
  return days;
}
