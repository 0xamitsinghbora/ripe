import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ChefHatIcon, PlayIcon } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import CookMode from "@/components/mealPlan/CookMode";
import { eatPlanMealWithFeedback } from "@/components/mealPlan/eatPlanMeal";
import DiningOutGuide from "@/components/mealPlan/recipe/DiningOutGuide";
import RecipeActions from "@/components/mealPlan/recipe/RecipeActions";
import RecipeHero from "@/components/mealPlan/recipe/RecipeHero";
import RecipeIngredients from "@/components/mealPlan/recipe/RecipeIngredients";
import RecipeKitchen from "@/components/mealPlan/recipe/RecipeKitchen";
import RecipePlate from "@/components/mealPlan/recipe/RecipePlate";
import { RecipeError, RecipeLoading } from "@/components/mealPlan/recipe/RecipeStatus";
import { RecipeSteps, RecipeTips } from "@/components/mealPlan/recipe/RecipeSteps";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import SafeArea from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import { useAllMeals, useMealPlan, usePlanDay, useProfile } from "@/lib/db/hooks";
import { formatCookModeCard } from "@/lib/mealPlan/cookModeCard";
import { planMealStatus, planTargets, portionOf, todayPortions } from "@/lib/mealPlan/dayPortions";
import { mealRecipeRequest, useMealRecipe } from "@/lib/mealPlan/mealRecipes";
import { dayKey, dietOfDay, parsePlanDayRef, planDayAt, planDayRefFor, planMealKey, type PlanDayRef } from "@/lib/mealPlan/planDay";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import { scaleAmount } from "@/lib/mealPlan/recipeAmounts";
import useFoodName from "@/lib/mealPlan/useFoodName";
import safeGoBack from "@/lib/ui/safeGoBack";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { dayRollover } from "@/shared/domain";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";

/**
 * FD-09: how to make one of the plan's meals, written for the user's portion,
 * kitchen and diet. Opened with `day` (a weekday or "fasting") and `index`.
 */
export default function PlanMealRecipeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ day?: string; index?: string }>();
  const plan = useMealPlan();
  const index = Number(params.index ?? 0);
  const day = parsePlanDayRef(params.day);
  const meal = plan ? planDayAt(plan, day).meals.at(index) : undefined;

  if (plan && meal) return <Recipe plan={plan} meal={meal} day={day} index={index} />;
  return (
    <SafeArea edges={["bottom"]} style={styles.empty}>
      <EmptyState
        icon={ChefHatIcon}
        title={plan ? "Meal not found" : "No meal plan yet"}
        message={plan ? "This meal isn't in your plan any more." : "Make a plan to get a week of meals and how to cook them."}
        actionLabel={plan ? "Back to your meals" : "Make my plan"}
        onAction={() => {
          if (plan) safeGoBack(router, "/app/(tabs)/diet");
          else router.replace("/app/(mealPlan)/generate");
        }}
      />
    </SafeArea>
  );
}

type RecipeProps = { plan: DietPlan; meal: DietPlanMeal; day: PlanDayRef; index: number };

function Recipe({ plan, meal, day, index }: RecipeProps) {
  const { color } = useColors();
  const { data, targets } = useProfile();
  const logged = useAllMeals();
  const foodName = useFoodName();
  const [isCooking, setIsCooking] = useState(false);
  const isDiningOut = data?.travel?.active === true && data.travel.foodSetup === "dining_out";
  const diet = dietOfDay(plan, planDayAt(plan, day).kind);
  const slot = planMealLabel(meal, index, dayRollover(data));
  const key = planMealKey(meal, index);
  const today = new Date();
  const log = usePlanDay(dayKey(today));
  const status = planMealStatus(log, key, logged);
  // Today's meals are sized to what's logged already, as on the Food tab.
  const plate =
    planDayRefFor(plan, today) === day
      ? todayPortions({ meals: planDayAt(plan, day).meals, log, logged, targets: planTargets(plan, targets), today }).meals[index]
      : meal;
  const portion = portionOf(meal, plate);

  const appliances = data?.kitchenAppliances;
  const request = useMemo(
    () => mealRecipeRequest(meal, diet, plan.allergies, appliances),
    [meal, diet, plan.allergies, appliances],
  );
  const { load, retry } = useMealRecipe(request);
  const written = load.state === "done" ? load.recipe : undefined;
  const recipe = written && {
    ...written,
    ingredients: written.ingredients.map((item) => ({ ...item, amount: scaleAmount(item.amount, portion) })),
  };
  const canCook = !isDiningOut && recipe !== undefined && recipe.steps.length > 0;

  const eat = () => {
    eatPlanMealWithFeedback(key, plate);
  };

  return (
    <SafeArea edges={["bottom"]} style={styles.screen}>
      <Stack.Screen
        options={{
          title: isDiningOut ? "Eating out" : "",
          headerRight: isDiningOut
            ? undefined
            : () => (
                <RecipeActions
                  key={meal.name}
                  meal={meal}
                  cookCard={() => formatCookModeCard({ meal: plate, slotLabel: slot, recipe, formatFood: foodName })}
                />
              ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isDiningOut ? (
          <DiningOutGuide meal={plate} slot={slot} diet={diet} />
        ) : (
          <>
            <RecipeHero
              meal={plate}
              slot={slot}
              minutes={
                meal.minutes
                  ? Math.max(meal.minutes.total, meal.minutes.active)
                  : recipe
                    ? recipe.prepMinutes + recipe.cookMinutes
                    : undefined
              }
            />
            {status === undefined && portion !== 1 ? (
              <Text variant="subhead" weight="500" tone="textSecondary">
                {`A ${portion < 1 ? "smaller" : "bigger"} portion, to fit what you've logged today. The amounts here match it. If a step names an amount, use ${portion < 1 ? "a little less" : "a little more"}.`}
              </Text>
            ) : null}
            <RecipePlate title="On your plate" meal={plate} swap={{ plan, day, index, diet, meal, portion }} />
            {load.state === "loading" ? <RecipeLoading /> : null}
            {load.state === "error" ? <RecipeError code={load.code} onRetry={retry} /> : null}
            {recipe ? (
              <>
                {recipe.ingredients.length > 0 ? (
                  <RecipeIngredients key={meal.name} ingredients={recipe.ingredients} pantry={data?.pantryStaples} />
                ) : null}
                {recipe.steps.length > 0 ? <RecipeSteps steps={recipe.steps} /> : null}
                <RecipeTips tips={recipe.tips} />
              </>
            ) : null}
            <RecipeKitchen />
          </>
        )}
      </ScrollView>
      <View style={styles.footer}>
        <Button size="lg" variant={canCook ? "secondary" : "primary"} disabled={status !== undefined} style={styles.grow} onPress={eat}>
          {status === "eaten" ? "Eaten" : status === "skipped" ? "Skipped" : "Ate it"}
        </Button>
        {canCook ? (
          <Button
            size="lg"
            style={styles.cook}
            icon={<PlayIcon size={18} color={color("onAccent")} fill={color("onAccent")} />}
            onPress={() => {
              setIsCooking(true);
            }}
          >
            Start cooking
          </Button>
        ) : null}
      </View>
      {canCook ? (
        <CookMode
          visible={isCooking}
          steps={recipe.steps}
          tips={recipe.tips}
          doneLabel={status === undefined ? "Done cooking" : "Done"}
          onClose={() => {
            setIsCooking(false);
          }}
          onDone={() => {
            setIsCooking(false);
            if (status === undefined) eat();
          }}
        />
      ) : null}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 0 },
  empty: { flex: 1, justifyContent: "center", paddingHorizontal: gutter },
  content: { paddingHorizontal: gutter, paddingTop: space.sm, paddingBottom: space["3xl"], gap: space["2xl"] },
  footer: { flexDirection: "row", gap: space.sm, paddingHorizontal: gutter, paddingTop: space.sm, paddingBottom: space.md },
  grow: { flex: 1 },
  cook: { flex: 2 },
});
