import { at, first, last } from "@/lib/workout/utils/safeAccess";

export type WeighIn = { date: Date; weight: number };

type Params = {
  /** The day being scored. */
  day: Date;
  /** Bodyweight logged on `day`, if there is one. */
  logged: number | undefined;
  /** All weigh-ins, ascending by date. */
  weighIns: readonly WeighIn[];
};

/**
 * Bodyweight to score a day against.
 *
 * Uses the day's own weigh-in when present. Otherwise interpolates between the
 * surrounding weigh-ins, or holds the nearest one when the day sits outside the
 * recorded range. Returns null when there are no weigh-ins at all, which lets
 * `calculateScore` fall back to its default.
 */
export default function resolveBodyweight({
  day,
  logged,
  weighIns,
}: Params): number | null {
  if (logged != null) {
    return logged;
  }

  const nextIndex = weighIns.findIndex(
    (entry) => entry.date.getTime() > day.getTime()
  );

  if (nextIndex === -1) {
    // Every weigh-in predates this day: hold the most recent one.
    return last(weighIns)?.weight ?? null;
  }

  const prev = at(weighIns, nextIndex - 1);
  const next = at(weighIns, nextIndex);

  if (!prev || !next) {
    // The day precedes the first weigh-in: back-fill with it.
    return first(weighIns)?.weight ?? null;
  }

  const total = next.date.getTime() - prev.date.getTime();
  const dt = day.getTime() - prev.date.getTime();
  return prev.weight + (next.weight - prev.weight) * (dt / total);
}
