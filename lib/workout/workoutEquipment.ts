import type { WorkoutEquipment } from "@/shared/domain";

/** Equipment the user can toggle. Bodyweight is always included. */
export const SELECTABLE_EQUIPMENT: Exclude<WorkoutEquipment, "bodyweight">[] = [
  "barbell",
  "dumbbell",
  "machine",
  "cable",
  "kettlebell",
  "band",
];

export type EquipmentPreset = "gym" | "home" | "bodyweight";

export const EQUIPMENT_PRESETS: Record<EquipmentPreset, WorkoutEquipment[]> = {
  gym: ["barbell", "dumbbell", "machine", "cable", "bodyweight"],
  home: ["dumbbell", "kettlebell", "band", "bodyweight"],
  bodyweight: ["bodyweight"],
};

/** What a plan assumes when the user hasn't said: a commercial gym. */
export const DEFAULT_EQUIPMENT = EQUIPMENT_PRESETS.gym;

/** Sorted, de-duplicated, bodyweight always in. */
export function normalizeEquipment(items: readonly WorkoutEquipment[] | undefined): WorkoutEquipment[] {
  const set = new Set<WorkoutEquipment>(items && items.length > 0 ? items : DEFAULT_EQUIPMENT);
  set.add("bodyweight");
  return [...SELECTABLE_EQUIPMENT, "bodyweight" as const].filter((e) => set.has(e));
}

/** The preset these items exactly match, if any. */
export function matchingPreset(items: readonly WorkoutEquipment[]): EquipmentPreset | undefined {
  const key = normalizeEquipment(items).join(",");
  return (Object.keys(EQUIPMENT_PRESETS) as EquipmentPreset[]).find(
    (p) => normalizeEquipment(EQUIPMENT_PRESETS[p]).join(",") === key
  );
}
