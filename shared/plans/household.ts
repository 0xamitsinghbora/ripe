import type { HouseholdPartner, ProfileData } from "../domain";
import type { DietaryPreference, DietPlan, DietPlanMeal } from "../plans";
import { findPlanFoodByName, isFoodAllowed } from "./regionalDatabases";

/**
 * Household / couple shared-pot planning (ISS-032 / IN-06).
 * Computes a common shared base diet + modular non-shared add-ons and combined
 * cook/grocery scaling while strictly excluding health/safety/cycle fields.
 */

const DIET_STRICTNESS: Record<DietaryPreference, number> = {
  vegan: 6,
  jain: 5,
  vegetarian: 4,
  veg: 4,
  eggetarian: 3,
  pescatarian: 2,
  halal: 1,
  kosher: 1,
  no_beef: 1,
  none: 0,
};

/** Normalize legacy `"veg"` to `"vegetarian"`. */
function normDiet(d: DietaryPreference | undefined): DietaryPreference {
  if (!d) return "none";
  return d === "veg" ? "vegetarian" : d;
}

/** Strictest shared dietary base that both household members can eat from one pot. */
export function sharedBaseDiet(
  dietA: DietaryPreference | undefined,
  dietB: DietaryPreference | undefined
): DietaryPreference {
  const a = normDiet(dietA);
  const b = normDiet(dietB);
  // If one is Jain and the other Vegan, strictly vegetarian-vegan is the base, but for single pot pick stricter:
  return DIET_STRICTNESS[a] >= DIET_STRICTNESS[b] ? a : b;
}

/** Combined calorie scaling factor for shared-pot dishes: 1 for self + partner ratio clamped reasonably. */
export function householdScale(userKcal: number, partnerKcal?: number): { total: number; partnerShare: number } {
  const safeUser = Math.max(800, userKcal > 0 ? userKcal : 1800);
  const safePartner = Math.max(800, partnerKcal ?? safeUser);
  const partnerShare = Math.round(Math.min(2.5, Math.max(0.4, safePartner / safeUser)) * 100) / 100;
  return { total: Math.round((1 + partnerShare) * 100) / 100, partnerShare };
}

/** Whether a planned food fits into the household's shared cooking pot. */
export function isSharedPotFood(
  foodName: string,
  baseDiet: DietaryPreference,
  combinedAllergies: readonly string[]
): boolean {
  const tmpl = findPlanFoodByName(foodName);
  if (!tmpl) return true;
  return isFoodAllowed(tmpl, baseDiet, [...combinedAllergies]);
}

export type CookBriefMeal = {
  mealName: string;
  mealType?: DietPlanMeal["mealType"];
  sharedFoods: { name: string; combinedGrams: number }[];
  separateFoods: { name: string; grams: number }[];
};

export type HouseholdCookBrief = {
  partnerName: string;
  baseDiet: DietaryPreference;
  totalScale: number;
  meals: CookBriefMeal[];
};

/** Builds a combined brief for the cook / family distinguishing shared pot vs separate modular items. */
export function buildHouseholdCookBrief(
  meals: readonly DietPlanMeal[],
  userDiet: DietaryPreference | undefined,
  userAllergies: readonly string[] | undefined,
  userKcal: number,
  partner: HouseholdPartner
): HouseholdCookBrief {
  const baseDiet = sharedBaseDiet(userDiet, partner.dietaryPreference);
  const combinedAllergies = [...new Set([...(userAllergies ?? []), ...(partner.allergies ?? [])])].filter(
    (a) => a !== "none"
  );
  const { total } = householdScale(userKcal, partner.targetCalories);

  return {
    partnerName: partner.name.trim() || "Partner",
    baseDiet,
    totalScale: total,
    meals: meals.map((meal) => {
      const sharedFoods: { name: string; combinedGrams: number }[] = [];
      const separateFoods: { name: string; grams: number }[] = [];
      for (const food of meal.foods) {
        if (isSharedPotFood(food.name, baseDiet, combinedAllergies)) {
          sharedFoods.push({ name: food.name, combinedGrams: Math.round(food.grams * total) });
        } else {
          separateFoods.push({ name: food.name, grams: Math.round(food.grams) });
        }
      }
      return {
        mealName: meal.name,
        mealType: meal.mealType,
        sharedFoods,
        separateFoods,
      };
    }),
  };
}

/** Formats the household cook brief into a clean, shareable WhatsApp/clipboard note. */
export function formatHouseholdCookText(brief: HouseholdCookBrief): string {
  const header = `Kitchen brief (For 2 with ${brief.partnerName} · ${brief.baseDiet} shared base)`;
  const lines = brief.meals.map((m) => {
    const shared = m.sharedFoods.map((f) => `${f.name} (${f.combinedGrams} g)`).join(" + ");
    const sep = m.separateFoods.length
      ? ` | Separate for you: ${m.separateFoods.map((f) => `${f.name} (${f.grams} g)`).join(", ")}`
      : "";
    return `• ${m.mealName}: ${shared || "Separate meal"}${sep}`;
  });
  return [header, ...lines].join("\n");
}

const INVITE_PREFIX = "RIPE-HH-";

/**
 * Encodes ONLY kitchen/diet sharing fields (no weight, safety, or cycle data)
 * into a shareable invite string for a partner.
 */
export function encodeHouseholdInvite(
  data: Pick<ProfileData, "dietaryPreference" | "culinaryPreference" | "allergies">,
  name: string,
  targetCalories?: number
): string {
  const payload: HouseholdPartner = {
    name: name.trim().slice(0, 40) || "Partner",
    dietaryPreference: data.dietaryPreference ?? "none",
    ...(data.culinaryPreference ? { culinaryPreference: data.culinaryPreference } : {}),
    ...(data.allergies?.length ? { allergies: data.allergies.filter((a) => a !== "none").slice(0, 20) } : {}),
    ...(targetCalories ? { targetCalories: Math.round(targetCalories) } : {}),
  };
  return INVITE_PREFIX + encodeURIComponent(JSON.stringify(payload));
}

/** Decodes a partner's kitchen invite string, returning null on invalid input. */
export function decodeHouseholdInvite(code: string): HouseholdPartner | null {
  const trimmed = code.trim();
  if (!trimmed.startsWith(INVITE_PREFIX)) return null;
  try {
    const raw = JSON.parse(decodeURIComponent(trimmed.slice(INVITE_PREFIX.length))) as Record<string, unknown> | null;
    if (!raw || typeof raw.name !== "string" || typeof raw.dietaryPreference !== "string") return null;
    const partnerDiet = raw.dietaryPreference as HouseholdPartner["dietaryPreference"];
    return {
      name: raw.name.trim().slice(0, 40) || "Partner",
      dietaryPreference: partnerDiet,
      ...(typeof raw.culinaryPreference === "string"
        ? { culinaryPreference: raw.culinaryPreference as HouseholdPartner["culinaryPreference"] }
        : {}),
      ...(Array.isArray(raw.allergies) ? { allergies: raw.allergies.filter((a): a is string => typeof a === "string") } : {}),
      ...(typeof raw.targetCalories === "number" && raw.targetCalories >= 800 && raw.targetCalories <= 6000
        ? { targetCalories: Math.round(raw.targetCalories) }
        : {}),
    };
  } catch {
    return null;
  }
}

export function householdPlanSummary(plan: DietPlan, userKcal: number, partner: HouseholdPartner): {
  baseDiet: DietaryPreference;
  sharedItemsCount: number;
  separateItemsCount: number;
  totalScale: number;
} {
  const baseDiet = sharedBaseDiet(plan.dietaryPreference, partner.dietaryPreference);
  const { total } = householdScale(userKcal, partner.targetCalories);
  const allergies = [...new Set([...(plan.allergies ?? []), ...(partner.allergies ?? [])])].filter((a) => a !== "none");
  const foods = plan.days[0]?.meals.flatMap((m) => m.foods) ?? [];
  const sharedItemsCount = foods.filter((f) => isSharedPotFood(f.name, baseDiet, allergies)).length;
  return {
    baseDiet,
    sharedItemsCount,
    separateItemsCount: foods.length - sharedItemsCount,
    totalScale: total,
  };
}
