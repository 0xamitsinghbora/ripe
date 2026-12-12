import React from "react";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import { ScrollView, StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";
import { RefreshCwIcon, ShoppingBasketIcon } from "lucide-react-native";

import DietEmpty from "@/components/diet/DietEmpty";
import DietPlanView from "@/components/diet/DietPlanView";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import SafetyNotice from "@/components/ui/SafetyNotice";
import useSafetyGate from "@/lib/body/useSafetyGate";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { gutter, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { getBudgetLabel } from "@/lib/mealPlan/labels";
import { useTranslation } from "@/lib/i18n";

const GENERATE = "/app/(mealPlan)/generate" as Href;
const SHOPPING = "/app/(mealPlan)/shopping" as Href;

export default function DietTabScreen() {
  const bottomInset = useTabScreenBottomInset();
  const { t } = useTranslation();
  const router = useRouter();
  const plan = useMealPlan();
  const profile = useProfile();
  const currentData = profile.data;
  const { color } = useColors();
  const safety = useSafetyGate();
  const showPlanActions = plan !== null && !safety.hidesTargets;

  const openGenerate = () => {
    router.push(GENERATE);
  };

  const openShopping = () => {
    router.push(SHOPPING);
  };

  const header = (
    <View style={styles.header}>
      <Text variant="title1" numberOfLines={1} ellipsizeMode="tail" style={styles.headerTitle}>
        {t("diet.title")}
      </Text>
      <View style={styles.headerActions}>
        {showPlanActions ? (
          <PressableScale
            feedback="light"
            accessibilityRole="button"
            accessibilityLabel={t("shopping.title")}
            onPress={openShopping}
            style={[styles.headerBtn, { backgroundColor: color("surface") }]}
          >
            <ShoppingBasketIcon size={20} strokeWidth={1.75} color={color("text")} />
          </PressableScale>
        ) : null}
        {showPlanActions ? (
          <PressableScale
            feedback="light"
            accessibilityRole="button"
            accessibilityLabel={t("dietPlan.regenerate")}
            onPress={openGenerate}
            style={[styles.headerBtn, { backgroundColor: color("surface") }]}
          >
            <RefreshCwIcon size={20} strokeWidth={1.75} color={color("text")} />
          </PressableScale>
        ) : null}
      </View>
    </View>
  );

  let body: React.ReactNode;

  if (safety.gate !== undefined) {
    // Safety gates (ISS-021/022): no calorie targets and no meal plans.
    body = <SafetyNotice gate={safety.gate} missedPeriods={safety.missedPeriods} />;
  } else if (!plan) {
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
        budget={getBudgetLabel(currentData?.monthlyBudget, currentData?.country)}
        onGenerate={openGenerate}
      />
    );
  } else {
    body = <DietPlanView plan={plan} />;
  }

  return (
    // The gutter is on the scroll content, not the screen, so rows like the
    // seasonal drops can scroll out to the screen's edges.
    <SafeArea edges={["top"]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        {header}
        {body}
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: gutter,
    gap: space.xl,
    paddingBottom: space["2xl"],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingTop: space.sm,
  },
  headerTitle: {
    flex: 1,
    minWidth: 0,
  },
  headerActions: {
    flexDirection: "row",
    gap: space.sm,
    flexShrink: 0,
  },
  headerBtn: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
