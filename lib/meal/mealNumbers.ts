import { parseLocaleFloat } from "@/shared/math";

export const EMPTY_NUMBERS = {
  name: "",
  calories: "",
  protein: "",
  carbs: "",
  fat: "",
  fiber: "",
  sugar: "",
  sodium: "",
};

/** The fields of a meal known by its numbers, as typed. */
export type MealNumbers = typeof EMPTY_NUMBERS;

/** A typed number; blank, broken and negative are 0. */
export function typedNumber(text: string): number {
  const value = parseLocaleFloat(text);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Any of these is enough to log; the name never is. */
export function hasMealNumbers(numbers: MealNumbers): boolean {
  return [numbers.calories, numbers.protein, numbers.carbs, numbers.fat].some((text) => typedNumber(text) > 0);
}
