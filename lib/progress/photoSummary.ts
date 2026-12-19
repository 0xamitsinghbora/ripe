import { DAY_MS } from "@/shared/math";

/** "today", "yesterday", "5 days ago", "2 weeks ago", "3 months ago". */
export function formatRelativeDay(at: number, now: number): string {
  const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((midnight(now) - midnight(at)) / DAY_MS));
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 61) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}

/** "4 photos · last 2 weeks ago"; what the row says before the first one. */
export function photoSummary(takenAt: readonly number[], now: number): string {
  if (takenAt.length === 0) return "Add your first";
  const last = formatRelativeDay(Math.max(...takenAt), now);
  return `${takenAt.length === 1 ? "1 photo" : `${takenAt.length} photos`} · last ${last}`;
}
