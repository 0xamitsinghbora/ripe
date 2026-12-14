import type { WeightUnit } from "@/shared/domain";
import useMeasurementSystem from "./useMeasurementSystem";

/** "kg" or "lbs", from the measurement system. */
export default function useWeightUnit(): WeightUnit {
  return useMeasurementSystem() === "imperial" ? "lbs" : "kg";
}
