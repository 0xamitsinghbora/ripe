import { DAY_MS, HOUR_MS } from "@/shared/math";
import type { NotificationKind } from "./planner";

/**
 * Reminders that stop themselves: when one kind keeps going out and the user
 * never comes to the app after it, that kind goes quiet instead of nagging
 * forever. The user can turn it back on in Reminders.
 */
export type Delivery = { kind: NotificationKind; at: number };

/** How long the record of deliveries and app opens is kept. */
export const ENGAGEMENT_HISTORY_MS = 14 * DAY_MS;
/** A reminder counts as answered if the app was opened within this time after it. */
const ANSWER_WINDOW_MS = HOUR_MS;
/** Look back this far when deciding a kind is ignored. */
const IGNORE_WINDOW_MS = 7 * DAY_MS;
/** At least this many unanswered reminders of one kind in the window, and none answered. */
const MIN_IGNORED = 4;

/** Kinds that must never be muted this way: they are rare and the user asked for them. */
const NEVER_MUTE: ReadonlySet<NotificationKind> = new Set<NotificationKind>(["weekly", "trial"]);

function answered(delivery: Delivery, opens: readonly number[]): boolean {
  return opens.some((t) => t >= delivery.at && t - delivery.at <= ANSWER_WINDOW_MS);
}

/**
 * Kinds to mute now: in the last week at least 4 went out, and the app was
 * not opened within an hour of any of them. One answered reminder keeps the
 * kind on.
 */
export function kindsToMute(deliveries: readonly Delivery[], opens: readonly number[], now: number): NotificationKind[] {
  const recent = deliveries.filter((d) => d.at <= now && now - d.at <= IGNORE_WINDOW_MS);
  const byKind = new Map<NotificationKind, Delivery[]>();
  for (const d of recent) byKind.set(d.kind, [...(byKind.get(d.kind) ?? []), d]);
  const muted: NotificationKind[] = [];
  for (const [kind, list] of byKind) {
    if (NEVER_MUTE.has(kind) || list.length < MIN_IGNORED) continue;
    // The last one may still be answered: only judge once its window has passed.
    const judged = list.filter((d) => now - d.at > ANSWER_WINDOW_MS);
    if (judged.length < MIN_IGNORED) continue;
    if (!list.some((d) => answered(d, opens))) muted.push(kind);
  }
  return muted.sort();
}

/**
 * Reminders that went out since the last run: those the app had scheduled
 * whose time has passed. `scheduled` is what the last run planned.
 */
export function newlyDelivered(scheduled: readonly Delivery[], now: number): Delivery[] {
  return scheduled.filter((s) => s.at <= now);
}

/** Keeps only the last two weeks of a timestamped record. */
export function pruneHistory<T extends { at: number } | number>(items: readonly T[], now: number): T[] {
  return items.filter((item) => now - (typeof item === "number" ? item : item.at) <= ENGAGEMENT_HISTORY_MS);
}
