import {
  calculateBmi,
  getBmiClassification,
  isAsianHealthStandard,
  evaluateWaistRisk,
  evaluateWaistToHeightRatio,
  getClimateHydrationMultiplier,
} from "../lib/units/healthStandards";
import { calculateRecommendedHydration } from "../lib/nutrition/hydration";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

console.log("=== Testing Population-Specific BMI Cutoffs ===");

// 1. BMI Calculation
const bmi = calculateBmi(70, 175);
assert(bmi === 22.9, `70kg @ 175cm should be 22.9 BMI, got ${bmi}`);

// 2. BMI 23.5 in Asian country (India - IN) vs Western country (USA - US)
// In Asian guidelines, 23.5 is OVERWEIGHT (cutoffs: 18.5 - 22.9 is normal, 23.0 - 24.9 is overweight)
const asianBmi = getBmiClassification(23.5, { countryCode: "IN" });
assert(asianBmi.criteria === "asian", "India should use Asian criteria");
assert(asianBmi.category === "overweight", "23.5 BMI in India is Overweight");
assert(asianBmi.badgeText === "Overweight (Asian Health Criteria)", `Badge text: ${asianBmi.badgeText}`);

// In WHO Standard guidelines, 23.5 is NORMAL (cutoffs: 18.5 - 24.9 is normal)
const westernBmi = getBmiClassification(23.5, { countryCode: "US" });
assert(westernBmi.criteria === "who_standard", "USA should use WHO standard criteria");
assert(westernBmi.category === "normal", "23.5 BMI in USA is Normal");
assert(westernBmi.badgeText === "Normal (WHO Standard)", `Badge text: ${westernBmi.badgeText}`);

// 3. BMI 26.0: Obese Class I in Asian guidelines, Overweight in WHO standard
const asian26 = getBmiClassification(26.0, { countryCode: "JP" });
assert(asian26.category === "obese", "26.0 BMI in Japan is Obese (cutoff >= 25)");
const western26 = getBmiClassification(26.0, { countryCode: "GB" });
assert(western26.category === "overweight", "26.0 BMI in UK is Overweight (cutoff 25 - 29.9)");

// 4. Country check
assert(isAsianHealthStandard("IN"), "IN is Asian");
assert(isAsianHealthStandard("JP"), "JP is Asian");
assert(isAsianHealthStandard("CN"), "CN is Asian");
assert(!isAsianHealthStandard("US"), "US is not Asian");
assert(!isAsianHealthStandard("DE"), "DE is not Asian");

console.log("=== Testing Waist Circumference & WHtR ===");

// 5. Waist Circumference: 92 cm male
// Asian male: > 90 cm is Increased Risk
const asianWaist = evaluateWaistRisk(92, "male", "IN");
assert(asianWaist.status === "increased_risk", "92cm in Asian male is Increased Risk (>90)");

// Europid male: <= 94 cm is Healthy
const europidWaist = evaluateWaistRisk(92, "male", "US");
assert(europidWaist.status === "healthy", "92cm in Europid male is Healthy (<=94)");

// Female: > 80 cm is Increased Risk universally
const femaleWaist = evaluateWaistRisk(82, "female", "US");
assert(femaleWaist.status === "increased_risk", "82cm in female is Increased Risk (>80)");

// 6. Waist-to-Height Ratio (WHtR)
const healthyWhtr = evaluateWaistToHeightRatio(80, 175);
assert(healthyWhtr.category === "healthy", "80/175 = 0.46 should be Healthy Shape");
assert(healthyWhtr.ratio === 0.46, "Ratio is 0.46");

const riskWhtr = evaluateWaistToHeightRatio(95, 175);
assert(riskWhtr.category === "increased_risk", "95/175 = 0.54 should be Increased Risk");

console.log("=== Testing Climate-Aware Hydration Multipliers ===");

// 7. Climate zone multipliers
const uaeClimate = getClimateHydrationMultiplier("AE");
assert(uaeClimate.multiplier === 1.15, "UAE should have 1.15x tropical/arid multiplier");
assert(uaeClimate.climateZone === "tropical_arid", "UAE is tropical_arid");

const ukClimate = getClimateHydrationMultiplier("GB");
assert(ukClimate.multiplier === 1.0, "UK should have 1.0x temperate multiplier");

// 8. Hydration calculation with climate multiplier
// 70kg baseline = 70 * 35 = 2450 ml
// In temperate UK: 2450 ml
const ukHydration = calculateRecommendedHydration(70, "male", 0, "GB");
assert(ukHydration === 2450, `UK hydration should be 2450 ml, got ${ukHydration}`);

// In tropical/arid UAE or India: 2450 * 1.15 = 2817.5 -> rounded to 2800 ml
const uaeHydration = calculateRecommendedHydration(70, "male", 0, "AE");
assert(uaeHydration === 2800, `UAE hydration should be 2800 ml (+15%), got ${uaeHydration}`);

console.log("All Phase 6 health standards tests passed successfully!");
