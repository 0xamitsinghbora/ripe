import { format } from "date-fns";
import { useProfile } from "@/lib/db/hooks";
import { type DailyHydrationLog, getHydrationTarget, hydrationLogKey } from "@/lib/nutrition/hydration";
import { useStoredJson } from "@/lib/storage/mmkv";
import useMeasurementSystem from "@/lib/units/useMeasurementSystem";

/**
 * A day's water against the target, live: a glass logged on the + screen
 * shows wherever this is read.
 */
export default function useDayWater(date: Date) {
  const profile = useProfile();
  const system = useMeasurementSystem();
  // Always the profile's target. The log's own `targetMl` is saved without
  // the profile (2.5 L), so reading it made the target jump from 2.6 L to
  // 2.5 L on the first glass.
  const targetMl = getHydrationTarget(profile.data?.weight, profile.data?.sex);
  const [log] = useStoredJson<DailyHydrationLog | null>(hydrationLogKey(format(date, "yyyy-MM-dd")), null);
  return { totalMl: log?.totalMl ?? 0, targetMl, system };
}
