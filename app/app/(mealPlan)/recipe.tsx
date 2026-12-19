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
import { useMealPlan, usePlanDay, useProfile } from "@/lib/db/hooks";
import { formatCookModeCard } from "@/lib/mealPlan/cookModeCard";
import { mealRecipeRequest, useMealRecipe } from "@/lib/mealPlan/mealRecipes";
import { dayKey, dietOfDay, parsePlanDayRef, planDayAt, planMealKey, type PlanDayRef } from "@/lib/mealPlan/planDay";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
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
        message={plan ? "This meal isn’t in your plan any more." : "Make a plan to get a week of meals and how to cook them."}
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
  const { data } = useProfile();
  const foodName = useFoodName();
  const [isCooking, setIsCooking] = useState(false);
  const isDiningOut = data?.travel?.active === true && data.travel.foodSetup === "dining_out";
  const diet = dietOfDay(plan, planDayAt(plan, day).kind);
  const slot = planMealLabel(meal, index, dayRollover(data));
  const key = planMealKey(meal, index);
  const status = usePlanDay(dayKey(new Date()))[key]?.status;

  const appliances = data?.kitchenAppliances;
  const request = useMemo(
    () => mealRecipeRequest(meal, diet, plan.allergies, appliances),
    [meal, diet, plan.allergies, appliances],
  );
  const { load, retry } = useMealRecipe(request);
  const recipe = load.state === "done" ? load.recipe : undefined;
  const canCook = !isDiningOut && recipe !== undefined && recipe.steps.length > 0;

  const eat = () => {
    eatPlanMealWithFeedback(key, meal);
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
                  cookCard={() => formatCookModeCard({ meal, slotLabel: slot, recipe, formatFood: foodName })}
                />
              ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isDiningOut ? (
          <DiningOutGuide meal={meal} slot={slot} diet={diet} />
        ) : (
          <>
            <RecipeHero meal={meal} slot={slot} minutes={recipe ? recipe.prepMinutes + recipe.cookMinutes : undefined} />
            <RecipePlate title="On your plate" meal={meal} swap={{ plan, day, index, diet }} />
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
