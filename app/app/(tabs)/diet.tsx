import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  CircleDollarSignIcon,
  DumbbellIcon,
  FlameIcon,
  InfoIcon,
  RefreshCwIcon,
  SaladIcon,
  ScanBarcodeIcon,
  ShieldCheckIcon,
  TargetIcon,
} from "lucide-react-native";

import DietEmpty from "@/components/diet/DietEmpty";
import DietGenerating from "@/components/diet/DietGenerating";
import DietMealCard from "@/components/diet/DietMealCard";
import DietPlanSummary from "@/components/diet/DietPlanSummary";
import BarcodeScannerModal from "@/components/nutrition/BarcodeScannerModal";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { logDietPlanMeal, saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import type { CulinaryPreference, DietaryPreference } from "@/lib/mealPlan/regionalDatabases";
import type { DietPlanMeal } from "@/lib/server/types";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { getUserLocaleInfo } from "@/lib/units/localization";

const localeInfo = getUserLocaleInfo();

const generationStages = [
  "Analyzing calorie & macro targets for your goal…",
  "Applying your dietary preference…",
  "Excluding allergens…",
  `Optimizing local staples for your budget (${localeInfo.currencySymbol})…`,
  "Calculating portion sizes in grams…",
  "Meal plan ready!",
];

const stageChecklist = [
  "Calories & macros for your goal",
  "Dietary preference",
  "Allergen exclusion",
  "Budget-optimized ingredients",
  "Portion sizes in grams",
] as const;

export default function DietTabScreen() {
  const plan = useMealPlan();
  const profile = useProfile();
  const currentData = profile.data;
  const { color } = useColors();

  const [loggedMealIds, setLoggedMealIds] = useState<Record<string, boolean>>({});
  const [barcodeScannerVisible, setBarcodeScannerVisible] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);

  const currentGoal = plan?.goal ?? currentData?.goal ?? "maintain";
  const targetMacros = plan?.targetMacros ?? profile.targets;

  const goalBadge =
    currentGoal === "lose"
      ? { label: "Fat loss", icon: FlameIcon }
      : currentGoal === "gain"
        ? { label: "Muscle gain", icon: DumbbellIcon }
        : { label: "Maintenance", icon: TargetIcon };

  const handleStartGeneration = () => {
    setIsGenerating(true);
    setCompletedCount(0);

    const dietaryPreference: DietaryPreference = (currentData?.dietaryPreference as DietaryPreference) ?? "none";
    const culinaryPreference: CulinaryPreference = (currentData?.culinaryPreference as CulinaryPreference) ?? "auto";
    const allergies = currentData?.allergies ?? ["none"];
    const monthlyBudget = currentData?.monthlyBudget ?? "moderate";

    let current = 0;
    const interval = setInterval(() => {
      current += 1;
      setCompletedCount(Math.min(current, stageChecklist.length));
      if (current < stageChecklist.length) return;

      clearInterval(interval);
      void (async () => {
        try {
          const generated = await generatePersonalizedMealPlan({
            dietaryPreference,
            culinaryPreference,
            allergies,
            monthlyBudget,
            mealsPerDay: 3,
            targetCalories: profile.targets.calories,
            targetMacros: {
              protein: profile.targets.protein,
              fat: profile.targets.fat,
              carbs: profile.targets.carbs,
            },
            profile: currentData,
          });
          saveActiveMealPlan(generated);
          haptic.success();
        } catch {
          Toast.show({ text: "Couldn't generate a plan. Try again.", variant: "error" });
        } finally {
          setIsGenerating(false);
        }
      })();
    }, 450);
  };

  const handleLogMeal = (meal: DietPlanMeal, index: number) => {
    const key = meal.id ?? `meal-${index}`;
    try {
      logDietPlanMeal(meal);
      setLoggedMealIds((prev) => ({ ...prev, [key]: true }));
      haptic.success();
      Toast.show({ text: `${meal.name} logged to today`, variant: "success" });
    } catch {
      Toast.show({ text: "Couldn't log this meal. Try again.", variant: "error" });
    }
  };

  const openScanner = () => {
    setBarcodeScannerVisible(true);
  };

  if (isGenerating) {
    return (
      <DietGenerating
        stage={generationStages[completedCount] ?? ""}
        checklist={stageChecklist}
        completed={completedCount}
      />
    );
  }

  const header = (
    <View style={styles.header}>
      <Text variant="title1">Diet</Text>
      <View style={styles.headerActions}>
        <PressableScale hitSlop={4}
          accessibilityLabel="Scan a barcode"
          onPress={openScanner}
          style={[styles.headerBtn, { backgroundColor: color("surface") }]}
        >
          <ScanBarcodeIcon size={20} strokeWidth={1.75} color={color("text")} />
        </PressableScale>
        {plan ? (
          <PressableScale hitSlop={4}
            accessibilityLabel="Regenerate plan"
            onPress={handleStartGeneration}
            style={[styles.headerBtn, { backgroundColor: color("surface") }]}
          >
            <RefreshCwIcon size={20} strokeWidth={1.75} color={color("text")} />
          </PressableScale>
        ) : null}
      </View>
    </View>
  );

  let body: React.ReactNode;

  if (!plan) {
    const diet =
      currentData?.dietaryPreference === "vegetarian"
        ? "Vegetarian"
        : currentData?.dietaryPreference === "vegan"
          ? "Vegan"
          : "No preference";
    const allergies =
      currentData?.allergies && currentData.allergies.length > 0 && !currentData.allergies.includes("none")
        ? currentData.allergies.join(", ")
        : "None";

    body = (
      <DietEmpty
        calories={profile.targets.calories}
        diet={diet}
        allergies={allergies}
        budget={currentData?.monthlyBudget ?? "Moderate"}
        onGenerate={handleStartGeneration}
        onScan={openScanner}
      />
    );
  } else {
    const dietaryLabel =
      plan.dietaryPreference === "veg" ? "Vegetarian" : plan.dietaryPreference === "vegan" ? "Vegan" : "Omnivore";
    const allergiesText =
      plan.allergies && plan.allergies.length > 0 && !plan.allergies.includes("none")
        ? `${plan.allergies.map((a) => a.charAt(0).toUpperCase() + a.slice(1)).join(", ")}-free`
        : "No allergies";

    body = (
      <>
        <DietPlanSummary
          calories={plan.totalCalories}
          monthlyCost={plan.budgetAnalysis?.estimatedMonthlyTotal}
          planMacros={plan.totalMacros}
          targetMacros={targetMacros}
          notes={plan.notes}
          tags={[
            goalBadge,
            { label: dietaryLabel, icon: SaladIcon },
            { label: allergiesText, icon: ShieldCheckIcon },
            {
              label: plan.budgetAnalysis?.budgetTier ?? plan.monthlyBudget ?? "Budget",
              icon: CircleDollarSignIcon,
            },
          ]}
        />

        <View style={styles.section}>
          <Text variant="title2">Today&apos;s meals</Text>
          {plan.meals.map((meal, index) => {
            const key = meal.id ?? `meal-${index}`;
            return (
              <DietMealCard
                key={key}
                meal={meal}
                index={index}
                logged={loggedMealIds[key] ?? false}
                onLog={() => {
                  handleLogMeal(meal, index);
                }}
              />
            );
          })}
        </View>

        {plan.budgetAnalysis?.costSavingTips ? (
          <Surface style={styles.tips}>
            <View style={styles.inline}>
              <InfoIcon size={18} strokeWidth={1.75} color={color("text")} />
              <Text variant="headline">Budget tips</Text>
            </View>
            {plan.budgetAnalysis.costSavingTips.map((tip, idx) => (
              <View key={`tip-${idx}`} style={styles.tip}>
                <View style={[styles.bullet, { backgroundColor: color("textTertiary") }]} />
                <Text variant="subhead" tone="textSecondary" style={styles.flex}>
                  {tip}
                </Text>
              </View>
            ))}
          </Surface>
        ) : null}

        <Button variant="secondary" onPress={handleStartGeneration}>
          <View style={styles.inline}>
            <RefreshCwIcon size={16} color={color("text")} />
            <Text variant="headline">Regenerate plan</Text>
          </View>
        </Button>
      </>
    );
  }

  return (
    <SafeArea edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {header}
        {body}
      </ScrollView>
      <BarcodeScannerModal
        visible={barcodeScannerVisible}
        onClose={() => {
          setBarcodeScannerVisible(false);
        }}
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  scroll: {
    gap: space.xl,
    paddingBottom: space["2xl"],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: space.sm,
  },
  headerActions: {
    flexDirection: "row",
    gap: space.sm,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  section: {
    gap: space.md,
  },
  tips: {
    gap: space.md,
  },
  tip: {
    flexDirection: "row",
    gap: space.md,
    alignItems: "flex-start",
  },
  bullet: {
    width: 5,
    height: 5,
    borderRadius: radius.full,
    marginTop: 8,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  flex: {
    flex: 1,
  },
});
