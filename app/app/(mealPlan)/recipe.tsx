import { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { type Href, useLocalSearchParams } from "expo-router";
import { ChefHatIcon, ClockIcon } from "lucide-react-native";
import AppliancePicker from "@/components/mealPlan/AppliancePicker";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { ScreenHeader, ScreenHeaderBackButton, ScreenHeaderTitle } from "@/components/ui/screen/ScreenHeader";
import { useMealPlan, usePlanDay, useProfile } from "@/lib/db/hooks";
import { markPlanMealEaten } from "@/lib/db/repositories/planLogRepository";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { formatAmount } from "@/lib/food/formatAmount";
import { useTranslation } from "@/lib/i18n";
import { useMealRecipe } from "@/lib/mealPlan/mealRecipes";
import { dayKey, planMealKey, type PlanDayKind } from "@/lib/mealPlan/planDay";
import { haptic } from "@/lib/ui/haptics";
import { gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { MealRecipeRequest } from "@/shared/api";
import type { KitchenAppliance } from "@/shared/domain";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";

const PLAN = "/app/(mealPlan)" as Href;

/**
 * How to cook one of today's planned meals: the planned portion, then
 * ingredients, steps and tips written for the user's kitchen, diet and
 * language. Opened from a meal in the plan with `kind` and `index`.
 */
export default function PlanMealRecipeScreen() {
  const { color } = useColors();
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ kind?: string; index?: string }>();
  const plan = useMealPlan();
  const kind: PlanDayKind = params.kind === "veg" ? "veg" : "main";
  const index = Number(params.index ?? 0);
  const meals = plan ? (kind === "veg" && plan.vegDay ? plan.vegDay.meals : plan.meals) : [];
  const meal = meals.at(index);

  return (
    <View style={[styles.screen, { backgroundColor: color("bg") }]}>
      <ScreenHeader>
        <ScreenHeaderBackButton fallbackHref={PLAN} />
        <ScreenHeaderTitle title={t("recipe.title")} />
        <View style={styles.headerSpacer} />
      </ScreenHeader>
      {plan && meal ? (
        <Recipe plan={plan} meal={meal} kind={kind} index={index} />
      ) : (
        <View style={styles.empty}>
          <EmptyState icon={ChefHatIcon} title={t("recipe.missingTitle")} message={t("recipe.missingMsg")} />
        </View>
      )}
    </View>
  );
}

function Recipe({ plan, meal, kind, index }: { plan: DietPlan; meal: DietPlanMeal; kind: PlanDayKind; index: number }) {
  const { color } = useColors();
  const { t, language } = useTranslation();
  const profile = useProfile();
  const appliances = profile.data?.kitchenAppliances;
  const [editingKitchen, setEditingKitchen] = useState(false);
  const [draftKitchen, setDraftKitchen] = useState<KitchenAppliance[]>([]);

  const request = useMemo<MealRecipeRequest>(
    () => ({
      meal: { name: meal.name, mealType: meal.mealType, foods: meal.foods.map((f) => ({ name: f.name, grams: f.grams })) },
      dietaryPreference: kind === "veg" ? "vegetarian" : (plan.dietaryPreference ?? "none"),
      allergies: (plan.allergies ?? []).filter((a) => a !== "none"),
      ...(appliances?.length ? { appliances } : {}),
      language,
    }),
    [meal, kind, plan.dietaryPreference, plan.allergies, appliances, language]
  );
  const { load, retry } = useMealRecipe(request);

  const key = planMealKey(meal, index);
  const status = usePlanDay(dayKey(new Date()))[key]?.status;
  const slot = meal.mealType ? t(`mealType.${meal.mealType}`, undefined, meal.mealType) : t("dietPlan.meal", { count: index + 1 });
  const macros = meal.totalMacros;

  const saveKitchen = () => {
    if (profile.data) updateProfileData({ ...profile.data, kitchenAppliances: draftKitchen });
    setEditingKitchen(false);
  };

  const eat = () => {
    try {
      markPlanMealEaten(key, meal);
      haptic.success();
      Toast.show({ text: t("dietPlan.mealLogged", { name: meal.name }), variant: "success" });
    } catch {
      Toast.show({ text: t("dietPlan.logFailed"), variant: "error" });
    }
  };

  return (
    <>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text variant="caption" tone="textSecondary">
            {slot}
          </Text>
          <Text variant="title1">{meal.name}</Text>
          <Text variant="subhead" tone="textSecondary" numeric>
            {meal.totalCalories} kcal · {Math.round(macros?.protein ?? 0)}g P · {Math.round(macros?.carbs ?? 0)}g C ·{" "}
            {Math.round(macros?.fat ?? 0)}g F
          </Text>
          {load.state === "done" && load.recipe.prepMinutes + load.recipe.cookMinutes > 0 ? (
            <View style={styles.times}>
              <ClockIcon size={14} strokeWidth={2} color={color("textSecondary")} />
              <Text variant="subhead" tone="textSecondary" numeric>
                {t("recipe.times", { prep: load.recipe.prepMinutes, cook: load.recipe.cookMinutes })}
              </Text>
            </View>
          ) : null}
        </View>

        <Section title={t("recipe.yourPortion")}>
          <Surface padding="none">
            {meal.foods.map((food, i) => (
              <Row key={`${food.name}-${i}`} first={i === 0} name={food.name} amount={formatAmount(food.name, food.grams, t)} />
            ))}
          </Surface>
        </Section>

        <Section title={t("recipe.kitchen")}>
          {editingKitchen ? (
            <Surface style={styles.kitchenEdit}>
              <AppliancePicker value={draftKitchen} onChange={setDraftKitchen} />
              <View style={styles.kitchenButtons}>
                <Button variant="ghost" size="sm" onPress={() => { setEditingKitchen(false); }}>
                  {t("common.cancel")}
                </Button>
                <Button size="sm" onPress={saveKitchen}>
                  {t("recipe.updateRecipe")}
                </Button>
              </View>
            </Surface>
          ) : (
            <Surface style={styles.kitchenRow}>
              <Text variant="subhead" tone="textSecondary" style={styles.flex}>
                {appliances?.length
                  ? appliances.map((a) => t(`kitchen.appliance.${a}`)).join(", ")
                  : t("recipe.kitchenDefault")}
              </Text>
              <Button
                variant="ghost"
                size="sm"
                onPress={() => {
                  setDraftKitchen(appliances ?? []);
                  setEditingKitchen(true);
                }}
              >
                {t("recipe.change")}
              </Button>
            </Surface>
          )}
        </Section>

        {load.state === "loading" ? (
          <View style={styles.status}>
            <ActivityIndicator color={color("textSecondary")} />
            <Text variant="subhead" tone="textSecondary">
              {t("recipe.writing")}
            </Text>
          </View>
        ) : load.state === "error" ? (
          <View style={styles.status}>
            <Text variant="body" tone="textSecondary" style={styles.center}>
              {t("recipe.failed")}
            </Text>
            <Button variant="secondary" size="sm" onPress={retry}>
              {t("dietPlan.tryAgain")}
            </Button>
          </View>
        ) : (
          <>
            {load.recipe.ingredients.length > 0 ? (
              <Section title={t("recipe.ingredients")}>
                <Surface padding="none">
                  {load.recipe.ingredients.map((item, i) => (
                    <Row key={`${item.name}-${i}`} first={i === 0} name={item.name} amount={item.amount} />
                  ))}
                </Surface>
              </Section>
            ) : null}

            <Section title={t("recipe.steps")}>
              <View style={styles.steps}>
                {load.recipe.steps.map((step, i) => (
                  <View key={i} style={styles.step}>
                    <View style={[styles.stepNumber, { backgroundColor: color("fill") }]}>
                      <Text variant="subhead" style={styles.bold} numeric>
                        {i + 1}
                      </Text>
                    </View>
                    <Text variant="body" style={styles.flex}>
                      {step}
                    </Text>
                  </View>
                ))}
              </View>
            </Section>

            {load.recipe.tips.length > 0 ? (
              <Section title={t("recipe.tips")}>
                <Surface style={styles.tips}>
                  {load.recipe.tips.map((tip, i) => (
                    <Text key={i} variant="subhead" tone="textSecondary">
                      • {tip}
                    </Text>
                  ))}
                </Surface>
              </Section>
            ) : null}

            <Text variant="caption" tone="textTertiary">
              {t("recipe.disclaimer")}
            </Text>
          </>
        )}
      </ScrollView>

      <View style={[styles.footer, { borderColor: color("border") }]}>
        <Button onPress={eat} disabled={status !== undefined}>
          {status === "eaten" ? t("dietPlan.eaten") : status === "skipped" ? t("dietPlan.skipped") : t("dietPlan.ateIt")}
        </Button>
      </View>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="caption" tone="textSecondary">
        {title.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

function Row({ name, amount, first }: { name: string; amount: string; first: boolean }) {
  const { color } = useColors();
  return (
    <View style={[styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: color("border") }]}>
      <Text variant="body" style={styles.flex}>
        {name}
      </Text>
      {amount ? (
        <Text variant="subhead" tone="textSecondary" numeric>
          {amount}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  headerSpacer: {
    width: 40,
  },
  empty: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: gutter,
  },
  content: {
    paddingHorizontal: gutter,
    paddingBottom: space["2xl"],
    gap: space.xl,
  },
  hero: {
    gap: space.xs,
  },
  times: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    marginTop: space.xs,
  },
  section: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  kitchenRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  kitchenEdit: {
    gap: space.md,
  },
  kitchenButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: space.sm,
  },
  status: {
    alignItems: "center",
    gap: space.md,
    marginTop: space.lg,
  },
  center: {
    textAlign: "center",
  },
  steps: {
    gap: space.lg,
  },
  step: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  bold: {
    fontWeight: "700",
  },
  tips: {
    gap: space.sm,
  },
  flex: {
    flex: 1,
  },
  footer: {
    paddingHorizontal: gutter,
    paddingTop: space.md,
    paddingBottom: space.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
