/**
 * Cardio, Endurance & Track Localization Engine
 *
 * Provides localized distance, pace, speed, elevation, and treadmill incline
 * calculations and formatters aligned with regional conventions (Metric vs Imperial).
 */

export type CardioMeasurementSystem = "metric" | "imperial";
export type CardioDistanceUnit = "km" | "mi" | "m" | "ft";
export type CardioPaceUnit = "min/km" | "min/mi";
export type ElevationUnit = "m" | "ft";

// Conversion constants
export const METERS_PER_KILOMETER = 1000;
export const METERS_PER_MILE = 1609.344;
export const FEET_PER_METER = 3.28084;
export const KILOMETERS_PER_MILE = 1.609344;
export const MILES_PER_KILOMETER = 0.621371192;

/**
 * Distance Conversions
 */
export function kmToMiles(km: number): number {
  return km * MILES_PER_KILOMETER;
}

export function milesToKm(miles: number): number {
  return miles * KILOMETERS_PER_MILE;
}

export function metersToFeet(meters: number): number {
  return meters * FEET_PER_METER;
}

export function feetToMeters(feet: number): number {
  return feet / FEET_PER_METER;
}

export function metersToKm(meters: number): number {
  return meters / METERS_PER_KILOMETER;
}

export function metersToMiles(meters: number): number {
  return meters / METERS_PER_MILE;
}

/**
 * Pace Conversions
 * Pace is typically expressed as total seconds per kilometer or mile.
 */
export function paceMinKmToMinMi(paceSecPerKm: number): number {
  return paceSecPerKm * KILOMETERS_PER_MILE;
}

export function paceMinMiToMinKm(paceSecPerMi: number): number {
  return paceSecPerMi * MILES_PER_KILOMETER;
}

/**
 * Format distance in appropriate regional unit (km for metric, mi for imperial).
 * Can accept distance in meters or kilometers/miles.
 */
export function formatDistance(
  distanceValue: number,
  options?: {
    system?: CardioMeasurementSystem;
    isMeters?: boolean;
    decimals?: number;
    showUnit?: boolean;
  }
): string {
  const system = options?.system ?? "metric";
  const isMeters = options?.isMeters ?? false;
  const decimals = options?.decimals ?? 2;
  const showUnit = options?.showUnit ?? true;

  let valueInUnit: number;
  let unitSuffix: string;

  if (system === "imperial") {
    unitSuffix = "mi";
    valueInUnit = isMeters ? metersToMiles(distanceValue) : kmToMiles(distanceValue);
  } else {
    unitSuffix = "km";
    valueInUnit = isMeters ? metersToKm(distanceValue) : distanceValue;
  }

  const formattedNum = valueInUnit.toFixed(decimals);
  return showUnit ? `${formattedNum} ${unitSuffix}` : formattedNum;
}

/**
 * Format pace into "M:SS /km" or "M:SS /mi".
 *
 * @param paceSeconds Pace in seconds per kilometer (canonical storage).
 * @param options Format options.
 */
export function formatPace(
  paceSecondsPerKm: number,
  options?: {
    system?: CardioMeasurementSystem;
    showUnit?: boolean;
  }
): string {
  const system = options?.system ?? "metric";
  const showUnit = options?.showUnit ?? true;

  if (paceSecondsPerKm <= 0 || !isFinite(paceSecondsPerKm)) {
    return "--:--";
  }

  const seconds =
    system === "imperial"
      ? paceMinKmToMinMi(paceSecondsPerKm)
      : paceSecondsPerKm;

  const minutes = Math.floor(seconds / 60);
  const remainingSecs = Math.round(seconds % 60);

  const formattedTime = `${minutes}:${remainingSecs.toString().padStart(2, "0")}`;
  const unitSuffix = system === "imperial" ? "/mi" : "/km";

  return showUnit ? `${formattedTime} ${unitSuffix}` : formattedTime;
}

/**
 * Parses a pace string like "5:30" into total seconds.
 */
export function parsePaceString(paceString: string): number | null {
  const parts = paceString.trim().split(":");
  if (parts.length !== 2) return null;

  const min = parseInt(parts[0], 10);
  const sec = parseInt(parts[1], 10);

  if (isNaN(min) || isNaN(sec) || sec < 0 || sec >= 60 || min < 0) {
    return null;
  }

  return min * 60 + sec;
}

/**
 * Format speed in km/h or mph.
 *
 * @param speedKmh Speed in km/h.
 */
export function formatSpeed(
  speedKmh: number,
  options?: {
    system?: CardioMeasurementSystem;
    decimals?: number;
    showUnit?: boolean;
  }
): string {
  const system = options?.system ?? "metric";
  const decimals = options?.decimals ?? 1;
  const showUnit = options?.showUnit ?? true;

  const val = system === "imperial" ? kmToMiles(speedKmh) : speedKmh;
  const suffix = system === "imperial" ? "mph" : "km/h";

  const formatted = val.toFixed(decimals);
  return showUnit ? `${formatted} ${suffix}` : formatted;
}

/**
 * Format elevation in meters or feet.
 *
 * @param meters Elevation in meters (canonical).
 */
export function formatElevation(
  meters: number,
  options?: {
    system?: CardioMeasurementSystem;
    showUnit?: boolean;
  }
): string {
  const system = options?.system ?? "metric";
  const showUnit = options?.showUnit ?? true;

  if (system === "imperial") {
    const feet = Math.round(metersToFeet(meters));
    return showUnit ? `${feet} ft` : String(feet);
  }

  const roundedM = Math.round(meters);
  return showUnit ? `${roundedM} m` : String(roundedM);
}

/**
 * Format treadmill incline percentage.
 *
 * @param percent Incline percent (e.g. 3.5 for 3.5%).
 */
export function formatIncline(percent: number): string {
  return `${percent.toFixed(1).replace(/\.0$/, "")}% incline`;
}
