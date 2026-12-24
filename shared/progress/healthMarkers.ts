import type { HealthGoalFocus, HealthMarkerEntry, HealthMarkerKey } from "../domain";

export type HealthMarkerGroup = "blood" | "cardio";

export type HealthMarkerMeta = {
  key: HealthMarkerKey;
  label: string;
  shortLabel: string;
  group: HealthMarkerGroup;
  /** Standard unit used across labs/devices worldwide & India. */
  unit: string;
  min: number;
  max: number;
  decimals: number;
};

export const HEALTH_MARKER_META: Record<HealthMarkerKey, HealthMarkerMeta> = {
  fasting_glucose: {
    key: "fasting_glucose",
    label: "Fasting glucose",
    shortLabel: "Glucose",
    group: "blood",
    unit: "mg/dL",
    min: 30,
    max: 600,
    decimals: 0,
  },
  hba1c: {
    key: "hba1c",
    label: "HbA1c",
    shortLabel: "HbA1c",
    group: "blood",
    unit: "%",
    min: 3,
    max: 20,
    decimals: 1,
  },
  total_cholesterol: {
    key: "total_cholesterol",
    label: "Total cholesterol",
    shortLabel: "Total chol.",
    group: "blood",
    unit: "mg/dL",
    min: 50,
    max: 600,
    decimals: 0,
  },
  ldl: {
    key: "ldl",
    label: "LDL cholesterol",
    shortLabel: "LDL",
    group: "blood",
    unit: "mg/dL",
    min: 10,
    max: 500,
    decimals: 0,
  },
  hdl: {
    key: "hdl",
    label: "HDL cholesterol",
    shortLabel: "HDL",
    group: "blood",
    unit: "mg/dL",
    min: 10,
    max: 200,
    decimals: 0,
  },
  triglycerides: {
    key: "triglycerides",
    label: "Triglycerides",
    shortLabel: "Triglycerides",
    group: "blood",
    unit: "mg/dL",
    min: 20,
    max: 2000,
    decimals: 0,
  },
  vitamin_d: {
    key: "vitamin_d",
    label: "Vitamin D",
    shortLabel: "Vit D",
    group: "blood",
    unit: "ng/mL",
    min: 1,
    max: 250,
    decimals: 1,
  },
  vitamin_b12: {
    key: "vitamin_b12",
    label: "Vitamin B12",
    shortLabel: "Vit B12",
    group: "blood",
    unit: "pg/mL",
    min: 20,
    max: 5000,
    decimals: 0,
  },
  ferritin: {
    key: "ferritin",
    label: "Ferritin",
    shortLabel: "Ferritin",
    group: "blood",
    unit: "ng/mL",
    min: 1,
    max: 2000,
    decimals: 0,
  },
  blood_pressure_systolic: {
    key: "blood_pressure_systolic",
    label: "Blood pressure (systolic)",
    shortLabel: "BP systolic",
    group: "cardio",
    unit: "mmHg",
    min: 60,
    max: 260,
    decimals: 0,
  },
  blood_pressure_diastolic: {
    key: "blood_pressure_diastolic",
    label: "Blood pressure (diastolic)",
    shortLabel: "BP diastolic",
    group: "cardio",
    unit: "mmHg",
    min: 30,
    max: 160,
    decimals: 0,
  },
  resting_heart_rate: {
    key: "resting_heart_rate",
    label: "Resting heart rate",
    shortLabel: "Resting HR",
    group: "cardio",
    unit: "bpm",
    min: 30,
    max: 220,
    decimals: 0,
  },
  vo2_max: {
    key: "vo2_max",
    label: "VO₂ max",
    shortLabel: "VO₂ max",
    group: "cardio",
    unit: "mL/kg/min",
    min: 10,
    max: 95,
    decimals: 1,
  },
};

export const HEALTH_GOAL_FOCUS_LABELS: Record<HealthGoalFocus, string> = {
  blood_sugar: "Blood sugar",
  cholesterol: "Cholesterol",
  vitamins: "Vitamins",
  blood_pressure: "Blood pressure",
  fatty_liver: "Fatty liver",
  pcos: "PCOS",
};

export function validateHealthMarkerValue(
  key: HealthMarkerKey,
  value: number,
): { ok: true; value: number } | { ok: false; message: string } {
  const meta = HEALTH_MARKER_META[key];
  if (!Number.isFinite(value)) {
    return { ok: false, message: `Enter a valid ${meta.label.toLowerCase()} reading.` };
  }
  if (value < meta.min || value > meta.max) {
    return {
      ok: false,
      message: `${meta.label} should be between ${meta.min} and ${meta.max} ${meta.unit}.`,
    };
  }
  const factor = 10 ** meta.decimals;
  return { ok: true, value: Math.round(value * factor) / factor };
}

export function formatHealthMarkerValue(key: HealthMarkerKey, value: number): string {
  const meta = HEALTH_MARKER_META[key];
  return `${meta.decimals > 0 ? value.toFixed(meta.decimals) : Math.round(value)} ${meta.unit}`;
}

export function formatHealthMarkerDelta(key: HealthMarkerKey, delta: number): string {
  const meta = HEALTH_MARKER_META[key];
  const abs = meta.decimals > 0 ? Math.abs(delta).toFixed(meta.decimals) : String(Math.round(Math.abs(delta)));
  if (Number(abs) === 0) return `0 ${meta.unit}`;
  return `${delta > 0 ? "+" : "−"}${abs} ${meta.unit}`;
}

export type MarkerSummary = {
  key: HealthMarkerKey;
  latest?: HealthMarkerEntry;
  previous?: HealthMarkerEntry;
  delta?: number;
  /** Oldest to newest entries for trend charting. */
  series: HealthMarkerEntry[];
};

export function summarizeHealthMarkers(entries: readonly HealthMarkerEntry[]): Record<HealthMarkerKey, MarkerSummary> {
  const byKey = new Map<HealthMarkerKey, HealthMarkerEntry[]>();
  for (const entry of entries) {
    const list = byKey.get(entry.key) ?? [];
    list.push(entry);
    byKey.set(entry.key, list);
  }
  const out = {} as Record<HealthMarkerKey, MarkerSummary>;
  for (const key of Object.keys(HEALTH_MARKER_META) as HealthMarkerKey[]) {
    const series = (byKey.get(key) ?? []).slice().sort((a, b) => a.at - b.at);
    const latest = series.at(-1);
    const previous = series.length >= 2 ? series.at(-2) : undefined;
    out[key] = {
      key,
      latest,
      previous,
      delta: latest && previous ? latest.value - previous.value : undefined,
      series,
    };
  }
  return out;
}
