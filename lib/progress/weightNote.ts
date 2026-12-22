import { DAY_MS } from "@/shared/math";

const CALM = "Daily ups and downs are normal; the trend is what counts.";

/** "−0.2 from yesterday. Daily ups and downs are normal…" Values are in the user's unit. */
export function weightNote({
  value,
  last,
  now,
}: {
  value: number;
  last?: { value: number; at: number };
  now: number;
}): string {
  if (!last) return CALM;
  const start = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
  const days = Math.round((start(now) - start(last.at)) / DAY_MS);
  const when =
    days <= 0 ? "earlier today" : days === 1 ? "yesterday" : days < 14 ? `${days} days ago` : "your last weigh-in";
  const change = Math.round((value - last.value) * 10) / 10;
  if (change === 0) return `Same as ${when}. ${CALM}`;
  return `${change < 0 ? "−" : "+"}${Math.abs(change).toFixed(1)} from ${when}. ${CALM}`;
}
