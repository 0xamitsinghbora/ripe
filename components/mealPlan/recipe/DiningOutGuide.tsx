import RecipeHero from "./RecipeHero";
import RecipePlate from "./RecipePlate";
import { RecipeTips } from "./RecipeSteps";
import { diningOutTips } from "@/lib/mealPlan/diningOutTips";
import type { DietaryPreference, DietPlanMeal } from "@/shared/plans";

type Props = { meal: DietPlanMeal; slot: string; diet: DietaryPreference };

/** The same meal while travelling: what to order instead of how to cook it. */
export default function DiningOutGuide({ meal, slot, diet }: Props) {
  const { proteinTips, orderingTips } = diningOutTips({ meal, diet });
  return (
    <>
      <RecipeHero meal={meal} slot={slot} />
      <RecipePlate title="What to order" meal={meal} />
      <RecipeTips title="More protein" tips={proteinTips} />
      <RecipeTips title="At a hotel or restaurant" tips={orderingTips} />
    </>
  );
}
