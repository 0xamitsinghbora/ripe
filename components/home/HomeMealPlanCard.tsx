import React from "react";
import { I18nManager, StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";
import {
  ArrowRightIcon,
  ChevronRightIcon,
  SparklesIcon,
  UtensilsIcon,
} from "lucide-react-native";

import Card from "../ui/Card";
import Text from "../ui/Text";
import Button from "../ui/Button";
import SafeArea from "../ui/SafeArea";
import getColor from "@/lib/ui/getColor";
import { useMealPlan } from "@/lib/db/hooks";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

export default function HomeMealPlanCard() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const plan = useMealPlan();

  if (plan) {
    const nextMeal = plan.meals.at(0);
    const dietaryLabel =
      plan.dietaryPreference === "veg"
        ? "Vegetarian"
        : plan.dietaryPreference === "vegan"
        ? "Vegan"
        : "Omnivore";

    return (
      <SafeArea edges={["left", "right"]} style={styles.safeArea}>
        <Button
          variant="base"
          size="base"
          onPress={() => {
            router.push("/app/(tabs)/diet" as Href);
          }}
        >
          <Card style={styles.activeCard}>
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
                    {dietaryLabel} Plan ({plan.totalCalories} kcal)
                  </Text>
                </View>
              </View>
              <ChevronRightIcon
                size={20}
                color={getColor("mutedForeground")}
                style={I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
              />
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
          </Card>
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
        <Card style={styles.bannerCard}>
          <View style={styles.bannerContent}>
            <View style={styles.bannerIconCircle}>
              <SparklesIcon size={20} color={getColor("primary")} />
            </View>
            <View style={{ flex: 1 }}>
              <Text size="16" weight="700">
                Generate Daily Meal Plan
              </Text>
              <Text size="12" color={getColor("mutedForeground")} style={{ marginTop: 2 }}>
                Customized for diet, allergies & monthly budget
              </Text>
            </View>
            <ArrowRightIcon
              size={18}
              color={getColor("foreground")}
              style={I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
            />
          </View>
        </Card>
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
