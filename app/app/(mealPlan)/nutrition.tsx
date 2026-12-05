import Nutrients from "@/components/nutrients/Nutrients";
import { getEmptyNutrients } from "@/config/nutrientsConfig";
import { useMealPlan } from "@/lib/db/hooks";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
import type { DietPlan } from "@/shared/plans";
import { useTranslation } from "@/lib/i18n";

/** Today's plan, nutrient by nutrient: the same screen Home's quality card opens. */
export default function PlanNutrientsScreen() {
  const plan = useMealPlan();
  const { t } = useTranslation();
  if (!plan) return <Nutrients nutrients={getEmptyNutrients()} title={t("dietPlan.todaysMeals")} />;
  return <PlanNutrients plan={plan} />;
}

function PlanNutrients({ plan }: { plan: DietPlan }) {
  const { t } = useTranslation();
  const { nutrients } = usePlanDayNutrition(plan, new Date());
  return <Nutrients nutrients={nutrients} title={t("dietPlan.todaysMeals")} />;
}
