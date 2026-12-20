import { formatNumber } from "@/shared/math";

/** "Dinner logged · 370 kcal left". Without a target it only says what was logged. */
export function loggedMessage(what: string, eaten: number, target: number): string {
  if (target <= 0) return `${what} logged`;
  const left = Math.round(target - eaten);
  if (left === 0) return `${what} logged · right on target`;
  return `${what} logged · ${formatNumber(Math.abs(left))} kcal ${left > 0 ? "left" : "over"}`;
}
