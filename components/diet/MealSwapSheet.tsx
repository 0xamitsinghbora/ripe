import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { mealSlot } from "@/components/meal/mealSlot";
import PromptField from "@/components/mealPlan/recipe/PromptField";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ErrorBanner from "@/components/ui/ErrorBanner";
import IconTile from "@/components/ui/IconTile";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import PressableRow from "@/components/ui/PressableRow";
import Skeleton from "@/components/ui/Skeleton";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { useProfile, useRecipes } from "@/lib/db/hooks";
import { getActiveMealPlan, saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { recipeToPlanMeal } from "@/lib/db/repositories/recipeRepository";
import { rememberPlanMealOutcome } from "@/lib/food/personal";
import { replacePlanMeal } from "@/lib/mealPlan/planDay";
import { dishExample } from "@/lib/mealPlan/ownDish";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import { swapReason } from "@/lib/mealPlan/swapReason";
import useMealSwaps, { type SwapTarget } from "@/lib/mealPlan/useMealSwaps";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import type { MealSwapPreference } from "@/shared/api";
import { dayRollover } from "@/shared/domain";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { formatInteger } from "@/shared/math";

export type { SwapTarget };

const PREFERENCES: { key: MealSwapPreference; label: string }[] = [
  { key: "quicker", label: "Quicker" },
  { key: "cheaper", label: "Cheaper" },
  { key: "more_protein", label: "+ Protein" },
  { key: "no_cook", label: "No-cook" },
];

type Props = { plan: DietPlan; target: SwapTarget | null; onClose: () => void };

/**
 * FD-08: other meals for this slot, each with a reason. A tap swaps at once;
 * Undo puts it back. Or the user types their own dish and gets its recipe.
 */
export default function MealSwapSheet({ plan, target, onClose }: Props) {
  // Keep showing the last meal while the sheet slides away.
  const [shown, setShown] = useState(target);
  if (target && target !== shown) setShown(target);
  return (
    <ModalSheet visible={target !== null} onClose={onClose}>
      {shown ? (
        <SwapChooser key={`${String(shown.ref)}-${shown.index}-${shown.meal.id ?? shown.meal.name}`} plan={plan} target={shown} onClose={onClose} />
      ) : null}
    </ModalSheet>
  );
}

function SwapChooser({ plan, target, onClose }: Props & { target: SwapTarget }) {
  const router = useRouter();
  const { data } = useProfile();
  const recipes = useRecipes();
  const swaps = useMealSwaps(plan, target);
  const { found, preference } = swaps;
  const { meal: original, displayMeal } = target;
  const shownMeal = displayMeal ?? original;
  const [ownDish, setOwnDish] = useState("");
  const slot = planMealLabel(original, target.index, dayRollover(data));
  // Saved recipes for this slot first, each at one serving; they can't be filtered.
  const saved = preference
    ? []
    : recipes
        .filter((r) => r.includeInDiet !== false)
        .map(recipeToPlanMeal)
        .sort((a, b) => Number(b.mealType === original.mealType) - Number(a.mealType === original.mealType));

  const choose = (meal: DietPlanMeal) => {
    const before = new Set(original.foods.map((f) => f.name));
    const after = new Set(meal.foods.map((f) => f.name));
    rememberPlanMealOutcome([...before].filter((n) => !after.has(n)), "swappedOut", [...(original.flavors ?? []), ...(original.textures ?? [])]);
    rememberPlanMealOutcome([...after].filter((n) => !before.has(n)), "swappedIn");
    trackEvent("meal_swapped", { meal_type: meal.mealType ?? original.mealType });
    saveActiveMealPlan(replacePlanMeal(plan, target.ref, target.index, { ...meal, mealType: original.mealType ?? meal.mealType }));
    onClose();
    haptic.success();
    Toast.show({
      text: `${slot} swapped`,
      variant: "success",
      action: {
        label: "Undo",
        onPress: () => {
          // On the plan as it is now, so other changes made since stay.
          const now = getActiveMealPlan();
          if (now) saveActiveMealPlan(replacePlanMeal(now, target.ref, target.index, original));
        },
      },
    });
  };

  const option = (meal: DietPlanMeal) => {
    const numbers = `${formatInteger(meal.totalCalories)} kcal · ${Math.round(meal.totalMacros?.protein ?? 0)} g protein`;
    const reason = swapReason(meal, shownMeal, { preference, pantry: data?.pantryStaples });
    return (
      <PressableRow
        key={meal.id ?? meal.name}
        accessibilityRole="button"
        accessibilityLabel={`Swap for ${meal.name}, ${numbers}${reason ? `, ${reason}` : ""}`}
        onPress={() => {
          choose(meal);
        }}
        style={styles.row}
      >
        <IconTile {...mealSlot(original.mealType)} size={40} />
        <View style={styles.grow}>
          <Text weight="600" numberOfLines={2}>
            {meal.name}
          </Text>
          <Text variant="caption" tone="textSecondary" numeric>
            {numbers}
          </Text>
          {reason ? (
            <Text variant="caption" weight="700">
              {reason}
            </Text>
          ) : null}
        </View>
      </PressableRow>
    );
  };

  return (
    <>
      <View>
        <Text variant="caption" tone="textSecondary" numeric>
          {`${slot} · ${Math.round(shownMeal.totalCalories)} kcal · ${Math.round(shownMeal.totalMacros?.protein ?? 0)} g protein`}
        </Text>
        <Text variant="title2" weight="800" accessibilityRole="header" numberOfLines={3}>
          {`Swap ${original.name} for`}
        </Text>
      </View>
      <PromptField
        value={ownDish}
        onChange={setOwnDish}
        onSend={() => {
          onClose();
          router.push({
            pathname: "/app/(mealPlan)/craving",
            params: { day: String(target.ref), index: String(target.index), prompt: ownDish.trim() },
          });
        }}
        label={`Something else for ${slot.toLowerCase()}`}
        sendLabel="Get the recipe"
        placeholder={`Something else? ${dishExample(original.mealType)}`}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroller} contentContainerStyle={styles.chips}>
        {PREFERENCES.map(({ key, label }) => (
          <Chip
            key={key}
            compact
            label={label}
            selected={preference === key}
            style={styles.chip}
            onPress={() => {
              swaps.prefer(key);
            }}
          />
        ))}
      </ScrollView>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {found.state === "loading" ? (
          <ListSection>
            {[0, 1, 2].map((i) => (
              <View key={i} style={styles.row}>
                <Skeleton style={styles.skeletonTile} />
                <View style={[styles.grow, styles.skeletonText]}>
                  <Skeleton style={{ height: 16, width: "70%" }} />
                  <Skeleton style={{ height: 12, width: "50%" }} />
                </View>
              </View>
            ))}
          </ListSection>
        ) : found.state === "error" ? (
          <ErrorBanner message="Couldn't find other meals. Check your connection and try again." actionLabel="Try again" onAction={swaps.startOver} />
        ) : found.meals.length > 0 ? (
          <>
            <ListSection>{found.meals.map(option)}</ListSection>
            <Button variant="text" size="sm" onPress={swaps.showOthers}>
              Show others
            </Button>
          </>
        ) : (
          <View style={styles.none}>
            <Text tone="textSecondary" style={styles.center}>
              {preference ? "Nothing like that fits this meal." : "No other meals fit your diet here."}
            </Text>
            {swaps.hasOffered ? (
              <Button variant="text" size="sm" onPress={swaps.startOver}>
                Show the first ones again
              </Button>
            ) : null}
          </View>
        )}
        {saved.length > 0 ? <ListSection title="Your recipes">{saved.map(option)}</ListSection> : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  chipScroller: { marginHorizontal: -18, flexGrow: 0 },
  chips: { flexDirection: "row", paddingHorizontal: 18, gap: space.xs },
  chip: { paddingHorizontal: space.sm + 2 },
  scroll: { flexShrink: 1, marginHorizontal: -18 },
  list: { gap: 14, paddingHorizontal: 18, paddingVertical: space.xs },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg },
  skeletonTile: { width: 40, height: 40 },
  skeletonText: { gap: space.sm },
  none: { alignItems: "center", gap: space.sm, paddingVertical: space.lg },
  center: { textAlign: "center" },
});
