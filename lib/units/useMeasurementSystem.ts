import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import type { MeasurementSystem } from "@/shared/domain";

/** The profile's measurement system, else the locale's (before onboarding). */
export default function useMeasurementSystem(): MeasurementSystem {
  return useProfile().data?.measurementSystem ?? getUserLocaleInfo().measurementSystem;
}
