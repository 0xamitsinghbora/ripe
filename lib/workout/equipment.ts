export type MeasurementSystem = "metric" | "imperial";
export type WeightUnit = "kg" | "lbs";

export type BarbellSpec = {
  id: string;
  name: string;
  shortName: string;
  weight: number; // in current unit
  unit: WeightUnit;
  gender?: "men" | "women" | "universal";
  diameterMm: number; // Olympic standard is 50mm collar
  description: string;
};

export type PlateSpec = {
  weight: number;
  unit: WeightUnit;
  color: string;
  textColor: string;
  heightRatio: number; // proportional diameter (0.0 to 1.0)
  widthPx: number; // thickness in pixels for visualizer
};

/**
 * Standard Olympic Barbells
 */
export const STANDARD_BARBELLS_METRIC: BarbellSpec[] = [
  {
    id: "olympic_men_20kg",
    name: "Olympic Men's Barbell",
    shortName: "20 kg Olympic",
    weight: 20,
    unit: "kg",
    gender: "men",
    diameterMm: 50,
    description: "Standard 20 kg (2.2m) Olympic barbell with 28mm shaft diameter.",
  },
  {
    id: "olympic_women_15kg",
    name: "Olympic Women's Barbell",
    shortName: "15 kg Olympic",
    weight: 15,
    unit: "kg",
    gender: "women",
    diameterMm: 50,
    description: "Standard 15 kg (2.01m) Olympic barbell with 25mm shaft diameter.",
  },
  {
    id: "technique_10kg",
    name: "Technique / Junior Bar",
    shortName: "10 kg Training",
    weight: 10,
    unit: "kg",
    gender: "universal",
    diameterMm: 50,
    description: "Lightweight 10 kg aluminum technique training bar.",
  },
  {
    id: "ez_curl_10kg",
    name: "EZ-Curl Barbell",
    shortName: "10 kg EZ-Curl",
    weight: 10,
    unit: "kg",
    gender: "universal",
    diameterMm: 50,
    description: "Cambered 10 kg barbell for curls and tricep extensions.",
  },
];

export const STANDARD_BARBELLS_IMPERIAL: BarbellSpec[] = [
  {
    id: "olympic_men_45lb",
    name: "Olympic Men's Barbell",
    shortName: "45 lb Olympic",
    weight: 45,
    unit: "lbs",
    gender: "men",
    diameterMm: 50,
    description: "Standard 45 lb Olympic barbell with 28.5mm shaft diameter.",
  },
  {
    id: "olympic_women_35lb",
    name: "Olympic Women's Barbell",
    shortName: "35 lb Olympic",
    weight: 35,
    unit: "lbs",
    gender: "women",
    diameterMm: 50,
    description: "Standard 35 lb Olympic barbell with 25mm shaft diameter.",
  },
  {
    id: "technique_25lb",
    name: "Technique / Training Bar",
    shortName: "25 lb Training",
    weight: 25,
    unit: "lbs",
    gender: "universal",
    diameterMm: 50,
    description: "Lightweight 25 lb technique training bar.",
  },
  {
    id: "ez_curl_25lb",
    name: "EZ-Curl Barbell",
    shortName: "25 lb EZ-Curl",
    weight: 25,
    unit: "lbs",
    gender: "universal",
    diameterMm: 50,
    description: "Cambered 25 lb barbell for bicep curls and skull crushers.",
  },
];

/**
 * Standard IWF Olympic Plate Colors & Specifications (Metric)
 */
export const METRIC_PLATES: PlateSpec[] = [
  {
    weight: 25,
    unit: "kg",
    color: "#EF4444", // IWF Red
    textColor: "#FFFFFF",
    heightRatio: 1.0, // 450mm standard diameter
    widthPx: 26,
  },
  {
    weight: 20,
    unit: "kg",
    color: "#3B82F6", // IWF Blue
    textColor: "#FFFFFF",
    heightRatio: 1.0, // 450mm standard diameter
    widthPx: 24,
  },
  {
    weight: 15,
    unit: "kg",
    color: "#EAB308", // IWF Yellow
    textColor: "#000000",
    heightRatio: 0.9,
    widthPx: 20,
  },
  {
    weight: 10,
    unit: "kg",
    color: "#22C55E", // IWF Green
    textColor: "#FFFFFF",
    heightRatio: 0.78,
    widthPx: 16,
  },
  {
    weight: 5,
    unit: "kg",
    color: "#F3F4F6", // IWF White
    textColor: "#111827",
    heightRatio: 0.65,
    widthPx: 13,
  },
  {
    weight: 2.5,
    unit: "kg",
    color: "#1F2937", // IWF Black
    textColor: "#FFFFFF",
    heightRatio: 0.52,
    widthPx: 10,
  },
  {
    weight: 1.25,
    unit: "kg",
    color: "#9CA3AF", // Chrome / Silver
    textColor: "#111827",
    heightRatio: 0.42,
    widthPx: 8,
  },
  {
    weight: 0.5,
    unit: "kg",
    color: "#D1D5DB", // Micro White/Silver
    textColor: "#111827",
    heightRatio: 0.34,
    widthPx: 6,
  },
];

/**
 * Standard Imperial Plates & Colors
 */
export const IMPERIAL_PLATES: PlateSpec[] = [
  {
    weight: 45,
    unit: "lbs",
    color: "#2563EB", // Standard Blue / Cast Iron
    textColor: "#FFFFFF",
    heightRatio: 1.0, // 17.7" standard diameter
    widthPx: 26,
  },
  {
    weight: 35,
    unit: "lbs",
    color: "#EAB308", // Yellow
    textColor: "#000000",
    heightRatio: 0.9,
    widthPx: 22,
  },
  {
    weight: 25,
    unit: "lbs",
    color: "#16A34A", // Green
    textColor: "#FFFFFF",
    heightRatio: 0.78,
    widthPx: 18,
  },
  {
    weight: 10,
    unit: "lbs",
    color: "#F3F4F6", // White
    textColor: "#111827",
    heightRatio: 0.65,
    widthPx: 14,
  },
  {
    weight: 5,
    unit: "lbs",
    color: "#1F2937", // Black
    textColor: "#FFFFFF",
    heightRatio: 0.52,
    widthPx: 10,
  },
  {
    weight: 2.5,
    unit: "lbs",
    color: "#9CA3AF", // Chrome / Silver
    textColor: "#111827",
    heightRatio: 0.42,
    widthPx: 8,
  },
  {
    weight: 1.25,
    unit: "lbs",
    color: "#D1D5DB", // Micro
    textColor: "#111827",
    heightRatio: 0.34,
    widthPx: 6,
  },
];

export type LoadedPlate = {
  weight: number;
  count: number;
  spec: PlateSpec;
};

export type PlateLoadingCalculation = {
  targetWeight: number;
  barWeight: number;
  unit: WeightUnit;
  weightPerSide: number;
  platesPerSide: LoadedPlate[];
  totalLoadedWeight: number;
  remainder: number;
  isExact: boolean;
};

/**
 * Calculates the exact plates to load onto each side of an Olympic barbell.
 */
export function calculatePlateLoad(params: {
  targetWeight: number;
  barWeight?: number;
  unit?: WeightUnit;
  availablePlateWeights?: number[];
}): PlateLoadingCalculation {
  const unit = params.unit ?? "kg";
  const defaultBar = unit === "lbs" ? 45 : 20;
  const barWeight = params.barWeight ?? defaultBar;
  const targetWeight = Math.max(barWeight, params.targetWeight);

  const platePool = unit === "lbs" ? IMPERIAL_PLATES : METRIC_PLATES;

  // Filter to available denominations if custom inventory supplied
  const availableSpecs = params.availablePlateWeights
    ? platePool.filter((p) => params.availablePlateWeights?.includes(p.weight))
    : platePool;

  const neededPerSide = Math.max(0, (targetWeight - barWeight) / 2);
  let remainingPerSide = neededPerSide;

  const platesPerSide: LoadedPlate[] = [];

  for (const spec of availableSpecs) {
    if (remainingPerSide >= spec.weight) {
      const count = Math.floor(remainingPerSide / spec.weight);
      if (count > 0) {
        platesPerSide.push({
          weight: spec.weight,
          count,
          spec,
        });
        remainingPerSide = Math.round((remainingPerSide - count * spec.weight) * 100) / 100;
      }
    }
  }

  const loadedPerSide = neededPerSide - remainingPerSide;
  const totalLoadedWeight = barWeight + loadedPerSide * 2;
  const remainder = Math.round(remainingPerSide * 2 * 100) / 100;

  return {
    targetWeight,
    barWeight,
    unit,
    weightPerSide: neededPerSide,
    platesPerSide,
    totalLoadedWeight,
    remainder,
    isExact: remainder === 0,
  };
}

/**
 * Returns default barbell for user's unit system and sex.
 */
export function getDefaultBarbell(
  unit: WeightUnit = "kg",
  sex: "male" | "female" = "male"
): BarbellSpec {
  const bars = unit === "lbs" ? STANDARD_BARBELLS_IMPERIAL : STANDARD_BARBELLS_METRIC;
  if (sex === "female") {
    return bars.find((b) => b.gender === "women") ?? bars[0];
  }
  return bars.find((b) => b.gender === "men") ?? bars[0];
}

/**
 * Formats a clean human-readable summary of plates to slide onto each side.
 * e.g. "2 × 20kg + 1 × 5kg each side"
 */
export function formatPlateSummary(
  plates: LoadedPlate[],
  unit: WeightUnit
): string {
  if (plates.length === 0) {
    return "Bar only (no plates)";
  }
  return plates
    .map((p) => `${p.count} × ${p.weight}${unit}`)
    .join(" + ")
    .concat(" each side");
}
