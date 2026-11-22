import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";

/** "kg" or "lbs", from the profile's measurement system (locale fallback). */
export default function useWeightUnit(): "kg" | "lbs" {
  const profile = useProfile();
  const system = profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem;
  return system === "imperial" ? "lbs" : "kg";
}
