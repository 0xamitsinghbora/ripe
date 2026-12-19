import { useMemo } from "react";
import { useMMKVString } from "react-native-mmkv";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { storage } from "@/lib/storage/mmkv";
import { readChecked, SHOPPING_CHECKED_KEY } from "./shoppingChecked";
import { buildShoppingList } from "./shoppingList";

/** The week's groceries for the active plan, with what is ticked. Empty while cooking is paused for travel. */
export default function useShoppingList() {
  const plan = useMealPlan();
  const { data, targets } = useProfile();
  const [checkedRaw] = useMMKVString(SHOPPING_CHECKED_KEY, storage);
  const travel = data?.travel?.active === true ? data.travel : undefined;
  const isPaused = travel !== undefined && travel.foodSetup !== "kitchen";
  const household = travel ? undefined : data?.household;
  const { pantryStaples, dietaryPreference, allergies } = data ?? {};
  const { calories } = targets;

  const sections = useMemo(
    () =>
      plan && !isPaused
        ? buildShoppingList(plan, undefined, undefined, pantryStaples, {
            settings: household,
            userDiet: dietaryPreference,
            userAllergies: allergies,
            userCalories: calories,
          })
        : [],
    [plan, isPaused, pantryStaples, household, dietaryPreference, allergies, calories],
  );
  const checked = useMemo(() => (plan ? readChecked(checkedRaw, plan) : new Set<string>()), [plan, checkedRaw]);
  const items = useMemo(() => sections.flatMap((section) => section.items), [sections]);

  return {
    plan,
    sections,
    checked,
    total: items.length,
    left: items.filter((item) => !checked.has(item.key)).length,
    isPaused,
    partner: household?.enabled ? household.partner : undefined,
  };
}
