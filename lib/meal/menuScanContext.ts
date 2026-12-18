import type { MenuScanContext } from "@/shared/api";
import type { DietaryPreference } from "@/shared/plans";

/** What a menu scan sends: what's left of today's calories and protein, diet and allergies. */
export function menuScanContext(input: {
  targetKcal: number;
  targetProtein: number;
  eaten: readonly { totalMacros?: { calories: number; protein: number } }[];
  diet?: DietaryPreference;
  allergies?: readonly string[];
}): MenuScanContext {
  const kcal = input.eaten.reduce((s, m) => s + (m.totalMacros?.calories ?? 0), 0);
  const protein = input.eaten.reduce((s, m) => s + (m.totalMacros?.protein ?? 0), 0);
  return {
    kcalLeft: Math.round(input.targetKcal - kcal),
    proteinLeft: Math.round(input.targetProtein - protein),
    ...(input.diet ? { diet: input.diet } : {}),
    ...(input.allergies?.length ? { allergies: [...input.allergies] } : {}),
  };
}
