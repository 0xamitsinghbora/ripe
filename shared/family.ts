/**
 * Family: separate accounts, each with its own plan, linked together. The head
 * sees how each member's day is going (only members who share it); whoever
 * cooks gets one prep list for everyone, one dish with each person's portion.
 * No weights, body measurements, periods or health conditions are ever shared.
 */
import { normalizeName } from "./math";

export const FAMILY_MAX_MEMBERS = 8;
/** Longest family name or name in the family. */
export const FAMILY_NAME_MAX = 40;
export const FAMILY_INVITE_CODE_LENGTH = 8;

/** What the user typed, as stored: "abcd-2345 " → "ABCD2345". */
export function normalizeInviteCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
export const FAMILY_ROLES = ["head", "member"] as const;
export type FamilyRole = (typeof FAMILY_ROLES)[number];

/** How one member's day is going, pushed by their phone. Percentages of their own targets. */
export type FamilyMemberStatus = {
  /** Local day, "yyyy-MM-dd". */
  day: string;
  mealsLogged: number;
  caloriesPct?: number;
  proteinPct?: number;
  waterPct?: number;
  workoutDone: boolean;
  /** Days in a row with something logged. */
  streakDays: number;
};

export type FamilyMember = {
  userId: string;
  displayName: string;
  role: FamilyRole;
  /** Gets the combined prep list. */
  isCook: boolean;
  /** Lets the head see this member's status. */
  shareStatus: boolean;
  /** Only for the head, and for the member themself. */
  status?: FamilyMemberStatus;
  statusUpdatedAt?: string;
};

export type Family = {
  id: string;
  name: string;
  members: FamilyMember[];
  /** Only the head gets it, to invite people. */
  inviteCode?: string;
};

/** One person's planned food for a meal, pushed so the cook can prep for all. */
export type FamilyPrepMeal = {
  day: string;
  mealType: "breakfast" | "lunch" | "dinner" | "snack";
  foods: { name: string; grams: number }[];
};

export type FamilyPrepDish = {
  name: string;
  totalGrams: number;
  /** Each person's portion, largest first. */
  portions: { name: string; grams: number }[];
};

export type FamilyPrepMealGroup = {
  mealType: FamilyPrepMeal["mealType"];
  /** Dishes most of the family eats first. */
  dishes: FamilyPrepDish[];
};

const MEAL_ORDER: FamilyPrepMeal["mealType"][] = ["breakfast", "lunch", "snack", "dinner"];

/**
 * One prep list for a day: the same food across people becomes one dish
 * cooked once, with each person's portion. Grams round to 5.
 */
export function combineFamilyPrep(
  members: readonly { name: string; meals: readonly FamilyPrepMeal[] }[],
  day: string,
): FamilyPrepMealGroup[] {
  const groups = new Map<FamilyPrepMeal["mealType"], Map<string, FamilyPrepDish>>();
  for (const member of members) {
    for (const meal of member.meals) {
      if (meal.day !== day) continue;
      const dishes = groups.get(meal.mealType) ?? new Map<string, FamilyPrepDish>();
      groups.set(meal.mealType, dishes);
      for (const food of meal.foods) {
        if (!(food.grams > 0)) continue;
        const key = normalizeName(food.name);
        const dish = dishes.get(key) ?? { name: food.name, totalGrams: 0, portions: [] };
        dishes.set(key, dish);
        const mine = dish.portions.find((p) => p.name === member.name);
        if (mine) mine.grams += food.grams;
        else dish.portions.push({ name: member.name, grams: food.grams });
      }
    }
  }
  const round5 = (g: number) => Math.round(g / 5) * 5;
  return MEAL_ORDER.filter((t) => groups.has(t)).map((mealType) => ({
    mealType,
    dishes: [...(groups.get(mealType)?.values() ?? [])]
      .map((d) => {
        const portions = d.portions
          .map((p) => ({ name: p.name, grams: round5(p.grams) }))
          .sort((a, b) => b.grams - a.grams || a.name.localeCompare(b.name));
        return { name: d.name, portions, totalGrams: portions.reduce((s, p) => s + p.grams, 0) };
      })
      .sort((a, b) => b.portions.length - a.portions.length || a.name.localeCompare(b.name)),
  }));
}

export type FamilyStatusLevel = "on_track" | "behind" | "not_logged" | "stale";

/** A one-word read of a member's day for the head's family card. */
export function familyStatusLevel(status: FamilyMemberStatus | undefined, today: string): FamilyStatusLevel {
  if (status?.day !== today) return "stale";
  if (status.mealsLogged === 0) return "not_logged";
  const protein = status.proteinPct ?? 100;
  const calories = status.caloriesPct ?? 100;
  return protein >= 60 && calories <= 115 ? "on_track" : "behind";
}

/**
 * One shopping list for the family from the prep lists of several days:
 * each food once, with its total grams, biggest first.
 */
export function familyShoppingList(
  days: readonly (readonly FamilyPrepMealGroup[])[],
): { name: string; totalGrams: number }[] {
  const totals = new Map<string, { name: string; totalGrams: number }>();
  for (const groups of days) {
    for (const group of groups) {
      for (const dish of group.dishes) {
        const key = normalizeName(dish.name);
        const item = totals.get(key) ?? { name: dish.name, totalGrams: 0 };
        item.totalGrams += dish.totalGrams;
        totals.set(key, item);
      }
    }
  }
  return [...totals.values()].sort((a, b) => b.totalGrams - a.totalGrams || a.name.localeCompare(b.name));
}
