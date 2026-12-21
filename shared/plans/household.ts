import type { HouseholdPartner, ProfileData } from "../domain";
import type { DietaryPreference, DietPlanMeal } from "../plans";
import { findPlanFoodByName, isFoodAllowed } from "./regionalDatabases";

/**
 * Household / couple shared-pot planning.
 * Computes a common shared base diet + modular non-shared add-ons and combined
 * cook/grocery scaling while strictly excluding health/safety/cycle fields.
 */

const DIET_STRICTNESS: Record<DietaryPreference, number> = {
  vegan: 4,
  jain: 3,
  vegetarian: 2,
  eggetarian: 1,
  none: 0,
};

function normDiet(d: DietaryPreference | undefined): DietaryPreference {
  if (!d) return "none";
  return d in DIET_STRICTNESS ? d : "none";
}

const JAIN_EXCLUDED_NAME = /\b(onions?|pyaz|garlic|lahsun|potato(?:es)?|aloo|carrots?|gajar|ginger|adrak|beetroot|radish|mooli|turnip|sweet potato|shakarkandi)\b/i;
const NON_VEGAN_NAME = /\b(milk|curd|dahi|yogh?urt|paneer|cheese|ghee|butter|lassi|chaas|buttermilk|whey|cream|honey|eggs?|chicken|mutton|lamb|beef|pork|fish|prawns?|shrimp|tuna|salmon)\b/i;

/** Strictest shared dietary base that both household members can eat from one pot. */
export function sharedBaseDiet(
  dietA: DietaryPreference | undefined,
  dietB: DietaryPreference | undefined
): DietaryPreference {
  const a = normDiet(dietA);
  const b = normDiet(dietB);
  return DIET_STRICTNESS[a] >= DIET_STRICTNESS[b] ? a : b;
}

/**
 * Full shared-pot dietary constraints. Most pairs collapse to one diet,
 * while Vegan + Jain requires BOTH (plant-based AND no root veg / alliums).
 */
export function sharedBaseDiets(
  dietA: DietaryPreference | undefined,
  dietB: DietaryPreference | undefined
): DietaryPreference[] {
  const a = normDiet(dietA);
  const b = normDiet(dietB);
  if ((a === "vegan" && b === "jain") || (a === "jain" && b === "vegan")) {
    return ["vegan", "jain"];
  }
  return [sharedBaseDiet(a, b)];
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
  baseDiet: DietaryPreference | readonly DietaryPreference[],
  combinedAllergies: readonly string[]
): boolean {
  const diets: readonly DietaryPreference[] = typeof baseDiet === "string" ? [baseDiet] : baseDiet;
  const tmpl = findPlanFoodByName(foodName);
  if (!tmpl) {
    if (diets.includes("jain") && JAIN_EXCLUDED_NAME.test(foodName)) return false;
    if (diets.includes("vegan") && NON_VEGAN_NAME.test(foodName)) return false;
    return true;
  }
  const allergies = [...combinedAllergies];
  return diets.every((diet) => isFoodAllowed(tmpl, diet, allergies));
}

type CookBriefMeal = {
  mealName: string;
  mealType?: DietPlanMeal["mealType"];
  sharedFoods: { name: string; combinedGrams: number }[];
  separateFoods: { name: string; grams: number }[];
};

type HouseholdCookBrief = {
  partnerName: string;
  baseDiet: DietaryPreference;
  baseDiets: DietaryPreference[];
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
  const baseDiets = sharedBaseDiets(userDiet, partner.dietaryPreference);
  const baseDiet = baseDiets[0] ?? "none";
  const combinedAllergies = [...new Set([...(userAllergies ?? []), ...(partner.allergies ?? [])])].filter(
    (a) => a !== "none"
  );
  const { total } = householdScale(userKcal, partner.targetCalories);

  return {
    partnerName: partner.name.trim() || "Partner",
    baseDiet,
    baseDiets,
    totalScale: total,
    meals: meals.map((meal) => {
      const sharedFoods: { name: string; combinedGrams: number }[] = [];
      const separateFoods: { name: string; grams: number }[] = [];
      for (const food of meal.foods) {
        if (isSharedPotFood(food.name, baseDiets, combinedAllergies)) {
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
  const label = brief.baseDiets.length > 1 ? brief.baseDiets.join(" + ") : brief.baseDiet;
  const header = `Kitchen brief (For 2 with ${brief.partnerName} · ${label} shared base)`;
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
