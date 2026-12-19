/** From 9 PM until 4 AM the day is winding down: log and go to sleep. */
export function isLateNight(date: Date): boolean {
  const hour = date.getHours();
  return hour >= 21 || hour < 4;
}

/** "Good morning" before noon, "Good afternoon" before 5 PM, "Good evening", then "Good night" from 9 PM. */
export function greetingFor(date: Date): string {
  if (isLateNight(date)) return "Good night";
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** Within this share of the target, either side, the day went to plan. */
const ON_PLAN_SHARE = 0.1;

/** Whether the day ended close to its target. */
export function isGoodDay(eaten: number, target: number): boolean {
  return target > 0 && Math.abs(target - eaten) <= target * ON_PLAN_SHARE;
}
