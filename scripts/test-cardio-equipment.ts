import {
  calculatePlateLoad,
  formatPlateSummary,
  getDefaultBarbell,
  STANDARD_BARBELLS_METRIC,
  STANDARD_BARBELLS_IMPERIAL,
} from "../lib/workout/equipment";
import {
  kmToMiles,
  milesToKm,
  metersToFeet,
  feetToMeters,
  formatDistance,
  formatPace,
  formatElevation,
  formatIncline,
  formatSpeed,
} from "../lib/workout/cardio";
import {
  mlToFlOz,
  flOzToMl,
  calculateRecommendedHydration,
  formatFluid,
  getHydrationPresets,
} from "../lib/nutrition/hydration";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

console.log("=== Testing Barbell & Plate Calculations ===");

// 1. Metric Olympic standard: 100 kg total with 20kg bar -> 40kg per side (25kg + 15kg or 2x20kg)
const load100kg = calculatePlateLoad({ targetWeight: 100, barWeight: 20, unit: "kg" });
assert(load100kg.totalLoadedWeight === 100, "100kg load total should equal 100");
assert(load100kg.weightPerSide === 40, "40kg needed per side");
assert(load100kg.isExact, "100kg should be exact");
console.log("100kg load:", formatPlateSummary(load100kg.platesPerSide, "kg"));

// 2. Metric 142.5 kg: 20kg bar -> 61.25kg per side -> 25 + 20 + 15 + 1.25
const load142 = calculatePlateLoad({ targetWeight: 142.5, barWeight: 20, unit: "kg" });
assert(load142.totalLoadedWeight === 142.5, "142.5kg load total should equal 142.5");
assert(load142.weightPerSide === 61.25, "61.25kg needed per side");
console.log("142.5kg load:", formatPlateSummary(load142.platesPerSide, "kg"));

// 3. Imperial Olympic standard: 225 lbs with 45lb bar -> 90 lbs per side (2x45 lbs)
const load225lb = calculatePlateLoad({ targetWeight: 225, barWeight: 45, unit: "lbs" });
assert(load225lb.totalLoadedWeight === 225, "225lb load total should equal 225");
assert(load225lb.weightPerSide === 90, "90lb needed per side");
assert(load225lb.platesPerSide[0].weight === 45 && load225lb.platesPerSide[0].count === 2, "2x45lb per side");
console.log("225lb load:", formatPlateSummary(load225lb.platesPerSide, "lbs"));

// 4. Default barbells
const defaultMenMetric = getDefaultBarbell("kg", "male");
assert(defaultMenMetric.weight === 20, "Men's metric bar is 20kg");
const defaultWomenMetric = getDefaultBarbell("kg", "female");
assert(defaultWomenMetric.weight === 15, "Women's metric bar is 15kg");
const defaultMenImperial = getDefaultBarbell("lbs", "male");
assert(defaultMenImperial.weight === 45, "Men's imperial bar is 45lbs");
const defaultWomenImperial = getDefaultBarbell("lbs", "female");
assert(defaultWomenImperial.weight === 35, "Women's imperial bar is 35lbs");

console.log("=== Testing Cardio Localization ===");

// Distance
assert(formatDistance(5000, { isMeters: true, system: "metric" }) === "5.00 km", "5000m is 5.00 km");
assert(formatDistance(5000, { isMeters: true, system: "imperial" }) === "3.11 mi", "5000m is 3.11 mi");

// Pace: 300 sec/km (5:00 min/km)
assert(formatPace(300, { system: "metric" }) === "5:00 /km", "300s is 5:00 /km");
assert(formatPace(300, { system: "imperial" }) === "8:03 /mi", "300s/km is ~8:03 /mi");

// Speed
assert(formatSpeed(10, { system: "metric" }) === "10.0 km/h", "10 km/h in metric");
assert(formatSpeed(10, { system: "imperial" }) === "6.2 mph", "10 km/h is 6.2 mph");

// Elevation & Incline
assert(formatElevation(100, { system: "metric" }) === "100 m", "100 m in metric");
assert(formatElevation(100, { system: "imperial" }) === "328 ft", "100 m in imperial");
assert(formatIncline(4.5) === "4.5% incline", "4.5% incline");

console.log("=== Testing Hydration Localization ===");

// Volume conversions
assert(Math.round(mlToFlOz(500) * 10) / 10 === 16.9, "500ml is 16.9 fl oz");
assert(Math.round(flOzToMl(16.907)) === 500, "16.9 fl oz is ~500ml");

// Hydration recommendation (70kg person)
const target70kg = calculateRecommendedHydration(70, "male");
assert(target70kg === 2450, "70kg * 35 = 2450 ml");

// Presets
const metricPresets = getHydrationPresets("metric");
assert(metricPresets.length === 5, "Metric has 5 presets");
const imperialPresets = getHydrationPresets("imperial");
assert(imperialPresets.length === 4, "Imperial has 4 presets");

// Fluid formatting
assert(formatFluid(500, "metric") === "500 ml", "500 ml formatted");
assert(formatFluid(2000, "metric") === "2 L", "2000 ml formatted as 2 L");
assert(formatFluid(500, "imperial") === "17 fl oz", "500 ml in imperial fl oz");

console.log("All workout, barbell, cardio, and hydration tests passed!");
