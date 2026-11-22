import React, { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Href, useRouter } from "expo-router";
import {
  CheckIcon,
  CircleDollarSignIcon,
  DumbbellIcon,
  FlameIcon,
  InfoIcon,
  PlusIcon,
  RefreshCwIcon,
  SaladIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TargetIcon,
} from "lucide-react-native";

import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import getColor from "@/lib/ui/getColor";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { logDietPlanMeal } from "@/lib/db/repositories/mealPlanRepository";
import type { DietPlanMeal } from "@/lib/server/types";
import {
  getDietaryPreferenceLabel,
  getCulinaryMeta,
  CulinaryPreference,
} from "@/lib/mealPlan/regionalDatabases";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

export default function MealPlanScreen() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const plan = useMealPlan();
  const profile = useProfile();
  const [loggedMealIds, setLoggedMealIds] = useState<Record<string, boolean>>({});

  const currentGoal = plan?.goal ?? profile.data?.goal ?? "maintain";
  const targetMacros = plan?.targetMacros ?? profile.targets;

  const goalBadge =
    currentGoal === "lose"
      ? { label: "Fat Loss & Cutting", Icon: FlameIcon }
      : currentGoal === "gain"
      ? { label: "Muscle Gain & Bulking", Icon: DumbbellIcon }
      : { label: "Recomp & Maintenance", Icon: TargetIcon };

  const handleLogMeal = (meal: DietPlanMeal, index: number) => {
    const key = meal.id ?? `meal-${index}`;
    try {
      logDietPlanMeal(meal);
      setLoggedMealIds((prev) => ({ ...prev, [key]: true }));
      Alert.alert(
        "Meal Logged!",
        `"${meal.name}" has been logged to today's meals. You can see it on your Home dashboard.`
      );
    } catch {
      Alert.alert("Error", "Could not log meal. Please try again.");
    }
  };

  if (!plan) {
    return (
      <View style={styles.screen}>
        <ScreenHeader>
          <ScreenHeaderBackButton
            fallbackHref={"/app/(tabs)" as Href}
            onPress={() => {
              router.replace("/app/(tabs)" as Href);
            }}
          />
          <ScreenHeaderTitle title="Meal Plan" />
          <View style={{ width: 40 }} />
        </ScreenHeader>

        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <SparklesIcon size={40} color={getColor("foreground")} />
          </View>
          <Title size="24" style={styles.emptyTitle}>
            No Meal Plan Yet
          </Title>
          <Text
            size="14"
            color={getColor("mutedForeground")}
            style={styles.emptySubtitle}
          >
            Generate a personalized meal plan customized for your dietary preference,
            allergies (lactose, gluten, etc.), and monthly grocery budget.
          </Text>
          <Button
            variant="primary"
            size="lg"
            style={styles.generateButton}
            onPress={() => {
              router.push("/app/(mealPlan)/generate" as Href);
            }}
          >
            <SparklesIcon size={18} color={getColor("background")} />
            <Text size="16" weight="600" color={getColor("background")}>
              Generate Meal Plan
            </Text>
          </Button>
        </View>
      </View>
    );
  }

  const dietaryLabel = getDietaryPreferenceLabel(plan.dietaryPreference);
  const culinaryInfo = plan.culinaryPreference
    ? getCulinaryMeta(plan.culinaryPreference as CulinaryPreference, profile.data?.country)
    : null;

  const allergiesText =
    plan.allergies && plan.allergies.length > 0
      ? `${plan.allergies.map((a) => a.charAt(0).toUpperCase() + a.slice(1)).join(", ")}-Free`
      : "No Allergies";

  return (
    <View style={styles.screen}>
      <ScreenHeader>
        <ScreenHeaderBackButton
          fallbackHref={"/app/(tabs)" as Href}
          onPress={() => {
            router.replace("/app/(tabs)" as Href);
          }}
        />
        <ScreenHeaderTitle title="Daily Meal Plan" />
        <ScreenHeaderButton accessibilityLabel="Regenerate plan"
          Icon={RefreshCwIcon}
          onPress={() => {
            router.push("/app/(mealPlan)/generate" as Href);
          }}
        />
      </ScreenHeader>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Preference & Goal Tags */}
        <View style={styles.tagRow}>
          <View style={styles.tag}>
            <goalBadge.Icon size={14} color={getColor("foreground")} />
            <Text size="12" weight="600" color={getColor("foreground")}>
              {goalBadge.label}
            </Text>
          </View>
          <View style={styles.tag}>
            <SaladIcon size={14} color={getColor("foreground")} />
            <Text size="12" weight="600" color={getColor("foreground")}>
              {dietaryLabel}
            </Text>
          </View>
          {culinaryInfo && (
            <View style={styles.tag}>
              <Text size="12" weight="600" color={getColor("foreground")}>
                {culinaryInfo.flag} {culinaryInfo.label.replace(" Cuisine", "")}
              </Text>
            </View>
          )}
          <View style={styles.tag}>
            <ShieldCheckIcon size={14} color={getColor("foreground")} />
            <Text size="12" weight="600" color={getColor("foreground")}>
              {allergiesText}
            </Text>
          </View>
          <View style={styles.tag}>
            <CircleDollarSignIcon size={14} color={getColor("foreground")} />
            <Text size="12" weight="600" color={getColor("foreground")}>
              {plan.budgetAnalysis?.budgetTier ?? plan.monthlyBudget ?? "Budget"}
            </Text>
          </View>
        </View>

        {/* Macro Summary Card (styled like OnboardingPlan recommendation box) */}
        <View style={styles.summaryContainer}>
          <View style={styles.summaryTopRow}>
            <View>
              <Text size="12" color={getColor("mutedForeground")} weight="600">
                DAILY ENERGY AS PER GOAL
              </Text>
              <Text size="28" weight="700">
                {plan.totalCalories}{" "}
                <Text size="16" weight="500" color={getColor("mutedForeground")}>
                  kcal
                </Text>
              </Text>
            </View>
            {plan.budgetAnalysis?.estimatedMonthlyTotal && (
              <View style={styles.costBadge}>
                <Text size="12" weight="600" color={getColor("foreground")}>
                  {plan.budgetAnalysis.estimatedMonthlyTotal}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.macrosRow}>
            <View style={styles.macroCard}>
              <Text size="12" color={getColor("mutedForeground")}>
                Protein
              </Text>
              <Text size="16" weight="700" color={getColor("protein")}>
                {Math.round(plan.totalMacros.protein)}g
              </Text>
              <Text size="10" color={getColor("mutedForeground")} weight="500">
                Target: {Math.round(targetMacros.protein)}g
              </Text>
            </View>
            <View style={styles.macroCard}>
              <Text size="12" color={getColor("mutedForeground")}>
                Carbs
              </Text>
              <Text size="16" weight="700" color={getColor("carb")}>
                {Math.round(plan.totalMacros.carbs)}g
              </Text>
              <Text size="10" color={getColor("mutedForeground")} weight="500">
                Target: {Math.round(targetMacros.carbs)}g
              </Text>
            </View>
            <View style={styles.macroCard}>
              <Text size="12" color={getColor("mutedForeground")}>
                Fats
              </Text>
              <Text size="16" weight="700" color={getColor("fat")}>
                {Math.round(plan.totalMacros.fat)}g
              </Text>
              <Text size="10" color={getColor("mutedForeground")} weight="500">
                Target: {Math.round(targetMacros.fat)}g
              </Text>
            </View>
          </View>

          {plan.notes && (
            <View style={styles.strategyBanner}>
              <Text size="12" color={getColor("mutedForeground")} style={{ lineHeight: 18 }}>
                {plan.notes}
              </Text>
            </View>
          )}
        </View>

        {/* Meal List */}
        <View style={styles.mealsHeaderRow}>
          <Title size="18">
            Planned Meals
          </Title>
          <Text size="12" color={getColor("mutedForeground")}>
            Tap &ldquo;Log&rdquo; to add to daily intake
          </Text>
        </View>

        <View style={styles.mealsContainer}>
          {plan.meals.map((meal, index) => {
            const key = meal.id ?? `meal-${index}`;
            const isLogged = loggedMealIds[key] ?? false;

            return (
              <Card key={key} style={styles.mealCard}>
                <View style={styles.mealCardHeader}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.slotBadge}>
                      <Text
                        size="10"
                        weight="700"
                        color={getColor("mutedForeground")}
                        style={styles.slotText}
                      >
                        {meal.mealType?.toUpperCase() ?? `MEAL ${index + 1}`}
                      </Text>
                    </View>
                    <Text size="16" weight="600" style={styles.mealTitle}>
                      {meal.name}
                    </Text>
                  </View>

                  {meal.estimatedCost && (
                    <Text size="14" weight="600" color={getColor("mutedForeground")}>
                      {meal.estimatedCost}
                    </Text>
                  )}
                </View>

                {/* Macro breakdown of this meal */}
                <View style={styles.mealMacroRow}>
                  <Text size="14" weight="600">
                    {meal.totalCalories} kcal
                  </Text>
                  <Text size="12" color={getColor("mutedForeground")}>•</Text>
                  <Text size="12" color={getColor("protein")} weight="500">
                    {Math.round(meal.totalMacros?.protein ?? 0)}g P
                  </Text>
                  <Text size="12" color={getColor("mutedForeground")}>•</Text>
                  <Text size="12" color={getColor("carb")} weight="500">
                    {Math.round(meal.totalMacros?.carbs ?? 0)}g C
                  </Text>
                  <Text size="12" color={getColor("mutedForeground")}>•</Text>
                  <Text size="12" color={getColor("fat")} weight="500">
                    {Math.round(meal.totalMacros?.fat ?? 0)}g F
                  </Text>
                </View>

                {/* Ingredients */}
                <View style={styles.foodList}>
                  {meal.foods.map((food, foodIdx) => (
                    <View key={`food-${foodIdx}`} style={styles.foodItem}>
                      <View style={styles.bulletDot} />
                      <Text size="14" style={styles.foodName}>
                        {food.name}
                      </Text>
                      <Text size="12" weight="500" color={getColor("mutedForeground")}>
                        {food.grams}g
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Log button */}
                <Button
                  variant={isLogged ? "outline" : "secondary"}
                  size="md"
                  style={styles.logButton}
                  onPress={() => {
                    handleLogMeal(meal, index);
                  }}
                  disabled={isLogged}
                >
                  {isLogged ? (
                    <>
                      <CheckIcon size={16} color={getColor("foreground")} strokeWidth={2.5} />
                      <Text size="14" weight="600" color={getColor("foreground")}>
                        Logged to Today
                      </Text>
                    </>
                  ) : (
                    <>
                      <PlusIcon size={16} color={getColor("foreground")} strokeWidth={2.5} />
                      <Text size="14" weight="600">
                        Log to Today
                      </Text>
                    </>
                  )}
                </Button>
              </Card>
            );
          })}
        </View>

        {/* Budget Tips Card */}
        {plan.budgetAnalysis?.costSavingTips && (
          <View style={styles.tipsContainer}>
            <View style={styles.tipsHeader}>
              <InfoIcon size={18} color={getColor("foreground")} />
              <Title size="16">
                Budget & Grocery Tips
              </Title>
            </View>
            <View style={styles.tipsList}>
              {plan.budgetAnalysis.costSavingTips.map((tip, idx) => (
                <View key={`tip-${idx}`} style={styles.tipItem}>
                  <Text size="14" color={getColor("mutedForeground")} weight="600">
                    &bull;
                  </Text>
                  <Text size="12" color={getColor("mutedForeground")} style={{ flex: 1, lineHeight: 18 }}>
                    {tip}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Regenerate Button */}
        <Button
          variant="secondary"
          size="lg"
          style={styles.regenerateButton}
          onPress={() => {
            router.push("/app/(mealPlan)/generate" as Href);
          }}
        >
          <RefreshCwIcon size={16} color={getColor("foreground")} />
          <Text size="14" weight="600">
            Regenerate Meal Plan
          </Text>
        </Button>
      </ScrollView>
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: getColor("background"),
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 16,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: getColor("secondary"),
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  summaryContainer: {
    backgroundColor: getColor("muted"),
    padding: 20,
    borderRadius: 16,
    gap: 16,
  },
  summaryTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  costBadge: {
    backgroundColor: getColor("secondary"),
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  macrosRow: {
    flexDirection: "row",
    gap: 10,
  },
  macroCard: {
    flex: 1,
    backgroundColor: getColor("background"),
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("secondary"),
    alignItems: "center",
    gap: 4,
  },
  strategyBanner: {
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: getColor("secondary"),
  },
  mealsHeaderRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: 6,
  },
  mealsContainer: {
    gap: 14,
  },
  mealCard: {
    padding: 16,
    borderRadius: 16,
    gap: 12,
  },
  mealCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  slotBadge: {
    marginBottom: 4,
  },
  slotText: {
    letterSpacing: 0.5,
  },
  mealTitle: {
    lineHeight: 22,
  },
  mealMacroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  foodList: {
    backgroundColor: getColor("secondary"),
    padding: 12,
    borderRadius: 12,
    gap: 8,
  },
  foodItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: getColor("mutedForeground"),
  },
  foodName: {
    flex: 1,
  },
  logButton: {
    flexDirection: "row",
    gap: 6,
    width: "100%",
  },
  tipsContainer: {
    backgroundColor: getColor("muted"),
    padding: 20,
    borderRadius: 16,
    gap: 12,
  },
  tipsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tipsList: {
    gap: 8,
  },
  tipItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  regenerateButton: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 12,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: getColor("secondary"),
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    textAlign: "center",
  },
  emptySubtitle: {
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 16,
  },
  generateButton: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 24,
  },
});
