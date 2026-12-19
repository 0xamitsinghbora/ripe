import { formatAmount } from "@/lib/food/formatAmount";
import type { FoodAisle } from "@/shared/plans";

export const AISLE_LABELS: Record<FoodAisle, string> = {
  veg: "Vegetables",
  fruit: "Fruit",
  protein: "Protein",
  dairy: "Dairy",
  grain: "Grains and breads",
  fat: "Oils, nuts and seeds",
  other: "Other",
};

type Section = { aisle: FoodAisle; items: readonly { key: string; name: string; grams: number }[] };

/** What's still to buy, as a message someone can shop from. */
export function shoppingListText(
  sections: readonly Section[],
  checked: ReadonlySet<string>,
  dates: string,
  foodName: (name: string) => string = (name) => name,
): string {
  const aisles = sections.flatMap(({ aisle, items }) => {
    const left = items.filter((item) => !checked.has(item.key));
    if (left.length === 0) return [];
    const lines = left.map((item) => `• ${foodName(item.name)}: ${formatAmount(item.name, item.grams)}`);
    return [[AISLE_LABELS[aisle], ...lines].join("\n")];
  });
  return [`Shopping list, ${dates}`, ...aisles].join("\n\n");
}
