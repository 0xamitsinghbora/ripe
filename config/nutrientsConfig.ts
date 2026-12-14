import { Nutrients } from "@/shared/domain";
import getColor from "@/lib/ui/getColor";

export type NutrientMetric = {
  id: string;
  label: string;
  unit: string;
  /**
   * Daily range in `unit`: at least the first, at most the second. Left out
   * where no daily amount is set (individual sugars, fibre fractions): the row
   * shows the amount only.
   */
  target?: [number, number];
  /** End of the bar, in `unit`. */
  max: number;
};

type NutrientCategory = {
  id: keyof Nutrients;
  categoryLabel: string;
  themeColor: string;
  metrics: NutrientMetric[];
};

const metric = (id: string, label: string, unit: string, target: [number, number] | undefined, max: number): NutrientMetric => ({
  id,
  label,
  unit,
  target,
  max,
});

/**
 * Rows of the nutrient screens. Values are stored in grams (vitamin D in IU)
 * and shown in each row's unit.
 *
 * Targets for vitamins, minerals and amino acids are for healthy adults from
 * ICMR-NIN "Nutrient Requirements for Indians" (2020), as in meal plans
 * (shared/plans/nutrients.ts): the higher of the male and female RDA, up to
 * the tolerable upper limit where one is set. Amino acids are the WHO/FAO/UNU
 * (2007) needs adopted by ICMR-NIN, for a 60 kg adult.
 */
export const nutrientsData: NutrientCategory[] = [
  {
    id: "carbs",
    categoryLabel: "Carbs & Sugars",
    themeColor: getColor("carbs"),
    metrics: [
      metric("total", "Total Carbs", "g", [225, 325], 400),
      metric("net", "Net Carbs", "g", [200, 300], 350),
      metric("fiber", "Fiber", "g", [25, 40], 60),
      metric("solubleFiber", "Soluble Fiber", "g", undefined, 20),
      metric("insolubleFiber", "Insoluble Fiber", "g", undefined, 40),
      metric("resistantStarch", "Resistant Starch", "g", undefined, 20),
      metric("betaGlucan", "Beta-glucan", "g", undefined, 10),
      metric("starch", "Starch", "g", undefined, 300),
      metric("sugar", "Total Sugars", "g", [0, 50], 100),
      metric("sucrose", "Sucrose", "g", undefined, 60),
      metric("glucose", "Glucose", "g", undefined, 40),
      metric("fructose", "Fructose", "g", undefined, 40),
      metric("lactose", "Lactose", "g", undefined, 40),
      metric("maltose", "Maltose", "g", undefined, 20),
      metric("galactose", "Galactose", "g", undefined, 10),
    ],
  },
  {
    id: "fats",
    categoryLabel: "Fats & Lipids",
    themeColor: getColor("fat"),
    metrics: [
      metric("total", "Total Fat", "g", [44, 78], 120),
      metric("saturated", "Saturated", "g", [0, 22], 50),
      metric("monounsaturated", "Monounsaturated", "g", [25, 45], 80),
      metric("polyunsaturated", "Polyunsaturated", "g", [12, 22], 40),
      // 2.5-9% and at least 0.5% of 2000 kcal (ICMR-NIN 2020, WHO/FAO 2010).
      metric("omega6", "Omega-6 (Linoleic)", "g", [5.5, 20], 30),
      metric("ala", "Omega-3 ALA", "g", [1.1, 8], 8),
      // WHO/FAO aim for 0.25 g of EPA + DHA together, so neither has its own.
      metric("epa", "Omega-3 EPA", "g", undefined, 1),
      metric("dha", "Omega-3 DHA", "g", undefined, 1),
      metric("trans", "Trans", "g", [0, 2], 5),
      metric("cholesterol", "Cholesterol", "mg", [0, 300], 600),
    ],
  },
  {
    id: "protein",
    categoryLabel: "Protein & Essential Amino Acids",
    themeColor: getColor("protein"),
    metrics: [
      metric("total", "Total Protein", "g", [60, 150], 220),
      metric("histidine", "Histidine", "g", [0.6, 3], 3),
      metric("isoleucine", "Isoleucine", "g", [1.2, 6], 6),
      metric("leucine", "Leucine", "g", [2.34, 12], 12),
      metric("lysine", "Lysine", "g", [1.8, 9], 9),
      metric("methionine", "Methionine", "g", [0.6, 3], 3),
      // Cystine and tyrosine count towards the methionine and phenylalanine needs
      // (WHO sets them only as pairs), so they have none of their own.
      metric("cystine", "Cystine", "g", undefined, 3),
      metric("phenylalanine", "Phenylalanine", "g", undefined, 6),
      metric("tyrosine", "Tyrosine", "g", undefined, 6),
      metric("threonine", "Threonine", "g", [0.9, 4.5], 4.5),
      metric("tryptophan", "Tryptophan", "g", [0.24, 1.5], 1.5),
      metric("valine", "Valine", "g", [1.56, 8], 8),
    ],
  },
  {
    id: "vitamins",
    categoryLabel: "Vitamins",
    themeColor: getColor("info"),
    metrics: [
      metric("a", "Vitamin A", "µg", [1000, 3000], 3000),
      metric("b1", "Thiamin (B1)", "mg", [1.4, 5], 5),
      metric("b2", "Riboflavin (B2)", "mg", [2, 6], 6),
      metric("b3", "Niacin (B3)", "mg", [14, 40], 40),
      metric("b5", "Pantothenic Acid (B5)", "mg", [5, 15], 15),
      metric("b6", "Vitamin B6", "mg", [1.9, 10], 10),
      metric("b7", "Biotin (B7)", "µg", [40, 120], 120),
      metric("b9", "Folate (B9)", "µg", [300, 1000], 1200),
      metric("b12", "Vitamin B12", "µg", [2.5, 10], 10),
      metric("c", "Vitamin C", "mg", [80, 1000], 1000),
      metric("d", "Vitamin D", "IU", [600, 4000], 4000),
      metric("e", "Vitamin E", "mg", [10, 50], 50),
      metric("k", "Vitamin K", "µg", [55, 300], 300),
      metric("choline", "Choline", "mg", [550, 1500], 1500),
    ],
  },
  {
    id: "minerals",
    categoryLabel: "Minerals",
    themeColor: getColor("fat"),
    metrics: [
      // WHO and ICMR-NIN: under 2 g of sodium (5 g of salt) a day.
      metric("sodium", "Sodium", "mg", [1500, 2000], 4000),
      metric("potassium", "Potassium", "mg", [3510, 6000], 6000),
      metric("calcium", "Calcium", "mg", [1000, 2500], 2500),
      metric("phosphorus", "Phosphorus", "mg", [1000, 4000], 4000),
      metric("magnesium", "Magnesium", "mg", [440, 800], 800),
      metric("iron", "Iron", "mg", [29, 45], 45),
      metric("zinc", "Zinc", "mg", [17, 40], 40),
      metric("copper", "Copper", "mg", [2, 10], 10),
      metric("manganese", "Manganese", "mg", [4, 11], 11),
      metric("selenium", "Selenium", "µg", [40, 400], 400),
      // Food tables leave out the iodine in iodized salt, most of a day's in India.
      metric("iodine", "Iodine", "µg", [150, 1100], 1100),
      // From the US/Canada Dietary Reference Intakes (NASEM), not ICMR-NIN like
      // the rows above: adequate intake (RDA for molybdenum) up to the upper
      // limit. Chromium has no upper limit, so its range ends at the bar's end.
      // Few food tables measure these; a row with no value reads "No data".
      metric("chromium", "Chromium", "µg", [35, 200], 200),
      metric("molybdenum", "Molybdenum", "µg", [45, 2000], 2000),
      metric("chloride", "Chloride", "mg", [2300, 3600], 5000),
      metric("fluoride", "Fluoride", "mg", [4, 10], 10),
    ],
  },
  {
    id: "other",
    categoryLabel: "Other",
    themeColor: getColor("text"),
    metrics: [
      metric("water", "Water", "ml", [2000, 3500], 5000),
      metric("caffeine", "Caffeine", "mg", [0, 400], 600),
      metric("alcohol", "Alcohol", "g", [0, 15], 100),
    ],
  },
];

export function getTargets(category: string, metricId: string): [number, number] {
  const categoryData = nutrientsData.find((cat) => cat.id === category);
  const metricData = categoryData?.metrics.find((met) => met.id === metricId);
  return metricData?.target ?? [0, 0];
}
