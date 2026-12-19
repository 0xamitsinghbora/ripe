/** Weekday names and letters, 0 = Sunday. */
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"] as const;

/** "Mon, Thu". */
export function shortWeekdays(days: readonly number[]): string {
  return days.map((day) => WEEKDAY_NAMES[day].slice(0, 3)).join(", ");
}
