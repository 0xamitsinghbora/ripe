import React from "react";
import { StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";
import {
  ArrowRightIcon,
  ChevronRightIcon,
  SparklesIcon,
  UtensilsIcon,
} from "lucide-react-native";

import Surface from "../ui/Surface";
import Text from "../ui/Text";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
import { useAllMeals, useMealPlan, usePlanDay, useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { getDietaryPreferenceLabel } from "@/lib/mealPlan/labels";
import { dayKey, donePlanMeals, planDayFor, planMealKey } from "@/lib/mealPlan/planDay";
import { dayOf, wakingDayStart } from "@/lib/progress/streaks";
import RTLMirror from "@/components/ui/RTLMirror";
import { useTranslation } from "@/lib/i18n";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useFoodName from "@/lib/mealPlan/useFoodName";

export default function HomeMealPlanCard({ date }: { date?: Date }) {
  const { t } = useTranslation();
  const foodName = useFoodName();
  const { color } = useColors();
  const router = useRouter();
  const plan = useMealPlan();
  const profileData = useProfile().data;
  const country = profileData?.country;
  const rollover = profileData?.dayRolloverMinutes ?? 0;
  const activeDay = date ? date.getTime() : dayOf(Date.now(), rollover);
  const activeDate = date ?? new Date(activeDay);
  const dayLog = usePlanDay(dayKey(activeDate));
  const allMeals = useAllMeals();

  if (plan) {
    const day = planDayFor(plan, activeDate);
    // The first of the day's meals not yet eaten, skipped, or logged some other
    // way (a lunch logged by photo covers the planned lunch).
    const dayStart = wakingDayStart(dayOf(activeDay, rollover), rollover);
    const dayEnd = dayStart + 86_400_000;
    const loggedOnDay = allMeals.filter(
      (m) => m.status === "done" && m.createdAt >= dayStart && m.createdAt < dayEnd
    );
    const done = donePlanMeals(day.meals, dayLog, loggedOnDay);
    const nextMeal = day.meals.find((meal, index) => !done.has(planMealKey(meal, index)));
    // Plans store "vegetarian" now ("veg" in old ones), and the other diets
    // have names too: only no preference is an omnivore plan. In India that
    // is "Non-veg", which never includes beef.
    const dietaryLabel =
      (!plan.dietaryPreference || plan.dietaryPreference === "none") && !getUserLocaleInfo(country).isIndianRegion
        ? t("dietPlan.omnivore")
        : getDietaryPreferenceLabel(plan.dietaryPreference, country);

    return (
      <SafeArea edges={["left", "right"]} style={styles.safeArea}>
        <PressableScale
          feedback="light"
          accessibilityRole="button"
          accessibilityLabel={`${dietaryLabel} Plan (${day.totalCalories} kcal)`}
          onPress={() => {
            router.push("/app/(tabs)/diet" as Href);
          }}
        >
          <Surface style={styles.activeCard}>
            <View style={styles.cardHeader}>
              <View style={styles.titleRow}>
                <UtensilsIcon size={18} strokeWidth={1.75} color={color("accent")} />
                <View style={styles.titleTextWrap}>
                  <Text variant="headline">
                    {t("home.activePlanSummary", { diet: dietaryLabel, calories: day.totalCalories })}
                  </Text>
                </View>
              </View>
              <View style={styles.chevronWrap}>
                <RTLMirror>
                  <ChevronRightIcon
                    size={18}
                    color={color("textTertiary")}
                  />
                </RTLMirror>
              </View>
            </View>

            {nextMeal ? (
              <View style={[styles.nextMealBox, { backgroundColor: color("fill", 0.5) }]}>
                <View style={styles.nextMealText}>
                  <Text variant="subhead" weight="600">
                    {t("home.recommendedMeal", { name: nextMeal.name })}
                  </Text>
                  <Text variant="caption" tone="textSecondary">
                    {nextMeal.foods.map((f) => foodName(f.name)).join(", ")}
                  </Text>
                </View>
                <Text variant="subhead" tone="textSecondary" numeric style={styles.nextMealKcal}>
                  {nextMeal.totalCalories} kcal
                </Text>
              </View>
            ) : null}
          </Surface>
        </PressableScale>
      </SafeArea>
    );
  }

  // No plan yet: the next thing a new user should do, so it goes straight to
  // making one (Home shows this card near the top until then).
  const openGenerate = () => {
    router.push("/app/(mealPlan)/generate" as Href);
  };
  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <PressableScale
        feedback="light"
        accessibilityRole="button"
        accessibilityLabel={t("home.generatePlanCta")}
        onPress={openGenerate}
      >
        <Surface style={styles.bannerCard}>
          <View style={styles.bannerContent}>
            <SparklesIcon size={20} strokeWidth={1.75} color={color("accent")} />
            <View style={{ flex: 1 }}>
              <Text variant="headline">
                {t("home.generatePlan")}
              </Text>
              <Text variant="caption" tone="textSecondary" style={{ marginTop: 2 }}>
                {t("home.generatePlanSub")}
              </Text>
            </View>
          </View>
          <View style={[styles.bannerButton, { backgroundColor: color("accentSoft") }]}>
            <Text variant="subhead" weight="600" color={color("accent")}>
              {t("home.generatePlanCta")}
            </Text>
            <RTLMirror>
              <ArrowRightIcon size={16} color={color("accent")} />
            </RTLMirror>
          </View>
        </Surface>
      </PressableScale>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    backgroundColor: "transparent",
    paddingTop: space.lg,
  },
  activeCard: {
    padding: space.lg,
    borderRadius: radius.lg,
    gap: space.md,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  titleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  titleTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  chevronWrap: {
    flexShrink: 0,
  },
  nextMealBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: space.md,
    borderRadius: radius.md,
    gap: space.md,
  },
  nextMealText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nextMealKcal: {
    flexShrink: 0,
  },
  bannerButton: {
    marginTop: space.md,
    minHeight: minTouch,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.lg,
    gap: space.sm,
  },
  bannerCard: {
    padding: space.lg,
    borderRadius: radius.lg,
  },
  bannerContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
});
