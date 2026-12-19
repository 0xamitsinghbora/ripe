import { differenceInCalendarDays } from "date-fns";

const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long" });
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long" });

/** The day a pause ends, as people say it: "Monday" within a week, then "12 January". */
export function restartLabel(day: number, today: number): string {
  return differenceInCalendarDays(day, today) < 7 ? weekday.format(day) : dayMonth.format(day);
}
