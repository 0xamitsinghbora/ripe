import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { RefreshCwIcon, ScanBarcodeIcon } from "lucide-react-native";

import DietEmpty from "@/components/diet/DietEmpty";
import DietGenerating from "@/components/diet/DietGenerating";
import DietPlanView from "@/components/diet/DietPlanView";
import BarcodeScannerModal from "@/components/nutrition/BarcodeScannerModal";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import type { CulinaryPreference, DietaryPreference } from "@/lib/mealPlan/regionalDatabases";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useTranslation } from "@/lib/i18n";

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
  const { t } = useTranslation();
  const plan = useMealPlan();
  const profile = useProfile();
  const currentData = profile.data;
  const { color } = useColors();

  const [barcodeScannerVisible, setBarcodeScannerVisible] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);

  const handleStartGeneration = () => {
    setIsGenerating(true);
    setCompletedCount(0);

    const dietaryPreference: DietaryPreference = (currentData?.dietaryPreference as DietaryPreference | undefined) ?? "none";
    const culinaryPreference: CulinaryPreference = (currentData?.culinaryPreference as CulinaryPreference | undefined) ?? "auto";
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
          Toast.show({ text: t("dietPlan.generateFailed"), variant: "error" });
        } finally {
          setIsGenerating(false);
        }
      })();
    }, 450);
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
      <Text variant="title1">{t("diet.title")}</Text>
      <View style={styles.headerActions}>
        <PressableScale hitSlop={4}
          accessibilityLabel={t("dietPlan.scanBarcode")}
          onPress={openScanner}
          style={[styles.headerBtn, { backgroundColor: color("surface") }]}
        >
          <ScanBarcodeIcon size={20} strokeWidth={1.75} color={color("text")} />
        </PressableScale>
        {plan ? (
          <PressableScale hitSlop={4}
            accessibilityLabel={t("dietPlan.regenerate")}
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
        ? t("dietPlan.vegetarian")
        : currentData?.dietaryPreference === "vegan"
          ? t("dietPlan.vegan")
          : t("dietPlan.noPreference");
    const allergies =
      currentData?.allergies && currentData.allergies.length > 0 && !currentData.allergies.includes("none")
        ? currentData.allergies.join(", ")
        : t("dietPlan.none");

    body = (
      <DietEmpty
        calories={profile.targets.calories}
        diet={diet}
        allergies={allergies}
        budget={t(`dietPlan.tier.${currentData?.monthlyBudget ?? "moderate"}`, undefined, currentData?.monthlyBudget)}
        onGenerate={handleStartGeneration}
        onScan={openScanner}
      />
    );
  } else {
    body = <DietPlanView plan={plan} onRegenerate={handleStartGeneration} />;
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
});
