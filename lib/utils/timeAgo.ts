import { DAY_MS, HOUR_MS } from "@/shared/math";

const MINUTE_MS = 60_000;

/** "just now", "4 minutes ago", "2 hours ago", "3 days ago". */
export function timeAgo(at: number, now: number): string {
  const past = Math.max(0, now - at);
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (past < MINUTE_MS) return "just now";
  if (past < HOUR_MS) return say(Math.floor(past / MINUTE_MS), "minute");
  if (past < DAY_MS) return say(Math.floor(past / HOUR_MS), "hour");
  return say(Math.floor(past / DAY_MS), "day");
}
