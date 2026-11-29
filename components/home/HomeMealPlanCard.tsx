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
import Button from "../ui/Button";
import SafeArea from "../ui/SafeArea";
import getColor from "@/lib/ui/getColor";
import { useMealPlan, usePlanDay } from "@/lib/db/hooks";
import { dayKey, planDayFor, planMealKey } from "@/lib/mealPlan/planDay";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import RTLMirror from "@/components/ui/RTLMirror";
import { useTranslation } from "@/lib/i18n";

export default function HomeMealPlanCard() {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const plan = useMealPlan();
  const todayLog = usePlanDay(dayKey(new Date()));

  if (plan) {
    const day = planDayFor(plan, new Date());
    // The first of today's meals not yet eaten or skipped.
    const nextMeal = day.meals.find((meal, index) => !todayLog[planMealKey(meal, index)]);
    const dietaryLabel =
      plan.dietaryPreference === "veg"
        ? t("dietPlan.vegetarian")
        : plan.dietaryPreference === "vegan"
        ? t("dietPlan.vegan")
        : t("dietPlan.omnivore");

    return (
      <SafeArea edges={["left", "right"]} style={styles.safeArea}>
        <Button
          variant="base"
          size="base"
          onPress={() => {
            router.push("/app/(tabs)/diet" as Href);
          }}
        >
          <Surface style={styles.activeCard}>
            <View style={styles.cardHeader}>
              <View style={styles.titleRow}>
                <View style={styles.iconCircle}>
                  <UtensilsIcon size={16} color={getColor("primary")} />
                </View>
                <View>
                  <Text size="12" color={getColor("mutedForeground")} weight="600">
                    ACTIVE MEAL PLAN
                  </Text>
                  <Text size="16" weight="700">
                    {dietaryLabel} Plan ({day.totalCalories} kcal)
                  </Text>
                </View>
              </View>
              <RTLMirror>
                <ChevronRightIcon
                  size={20}
                  color={getColor("mutedForeground")}
                />
              </RTLMirror>
            </View>

            {nextMeal ? (
              <View style={styles.nextMealBox}>
                <View style={{ flex: 1 }}>
                  <Text size="12" color={getColor("primary")} weight="700">
                    RECOMMENDED: {nextMeal.name.toUpperCase()}
                  </Text>
                  <Text size="12" color={getColor("mutedForeground")} numberOfLines={1}>
                    {nextMeal.foods.map((f) => f.name).join(", ")}
                  </Text>
                </View>
                <Text size="14" weight="600">
                  {nextMeal.totalCalories} kcal
                </Text>
              </View>
            ) : null}
          </Surface>
        </Button>
      </SafeArea>
    );
  }

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <Button
        variant="base"
        size="base"
        onPress={() => {
          router.push("/app/(tabs)/diet" as Href);
        }}
      >
        <Surface style={styles.bannerCard}>
          <View style={styles.bannerContent}>
            <View style={styles.bannerIconCircle}>
              <SparklesIcon size={20} color={getColor("primary")} />
            </View>
            <View style={{ flex: 1 }}>
              <Text size="16" weight="700">
                {t("home.generatePlan")}
              </Text>
              <Text size="12" color={getColor("mutedForeground")} style={{ marginTop: 2 }}>
                {t("home.generatePlanSub")}
              </Text>
            </View>
            <RTLMirror>
              <ArrowRightIcon
                size={18}
                color={getColor("foreground")}
              />
            </RTLMirror>
          </View>
        </Surface>
      </Button>
    </SafeArea>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  safeArea: {
    flex: 0,
    backgroundColor: "transparent",
    paddingTop: 16,
  },
  activeCard: {
    padding: 16,
    borderRadius: 18,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: getColor("secondary"),
    alignItems: "center",
    justifyContent: "center",
  },
  nextMealBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: getColor("muted", 0.6),
    padding: 12,
    borderRadius: 12,
    gap: 10,
  },
  bannerCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: getColor("secondary"),
  },
  bannerContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  bannerIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: getColor("secondary"),
    alignItems: "center",
    justifyContent: "center",
  },
});
