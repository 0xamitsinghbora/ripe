import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { CheckIcon, RefreshCwIcon, XIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import FullScreenModal from "@/components/workout/ui/FullScreenModal";
import * as api from "@/lib/api/client";
import { useTranslation } from "@/lib/i18n";
import { formatAmount } from "@/lib/food/formatAmount";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { getUserLocaleInfo } from "@/lib/units/localization";
import type { ProfileData } from "@/lib/db/types";
import type { CulinaryPreference, DietPlan, DietPlanMeal } from "@/shared/plans";
import type { PlanDayKind } from "@/lib/mealPlan/planDay";

export type SwapTarget = {
  meal: DietPlanMeal;
  index: number;
  kind: PlanDayKind;
  mealsPerDay: number;
};

type Props = {
  plan: DietPlan;
  profile?: ProfileData;
  target: SwapTarget | null;
  onClose: () => void;
  onChoose: (target: SwapTarget, meal: DietPlanMeal) => void;
};

type Load = { state: "loading" } | { state: "error" } | { state: "done" };

/**
 * Offers meals that could take a planned meal's place: same slot and diet,
 * about the same calories. "Show others" asks again without the foods
 * already offered.
 */
export default function MealSwapModal({ plan, profile, target, onClose, onChoose }: Props) {
  // Keep showing the last meal while the sheet slides away.
  const [shown, setShown] = useState(target);
  if (target && target !== shown) setShown(target);

  return (
    <FullScreenModal modalVisible={target !== null} setModalVisible={(visible) => { if (!visible) onClose(); }}>
      {shown ? (
        <SwapChooser
          // A new meal to swap starts over.
          key={`${shown.kind}-${shown.index}-${shown.meal.id ?? shown.meal.name}`}
          plan={plan}
          profile={profile}
          target={shown}
          onClose={onClose}
          onChoose={onChoose}
        />
      ) : null}
    </FullScreenModal>
  );
}

function SwapChooser({
  plan,
  profile,
  target,
  onClose,
  onChoose,
}: Omit<Props, "target"> & { target: SwapTarget }) {
  const { t } = useTranslation();
  const { color } = useColors();
  const [alternatives, setAlternatives] = useState<DietPlanMeal[]>([]);
  /** Foods offered in earlier rounds, left out of the next. */
  const [offered, setOffered] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoad({ state: "loading" });
    const locale = getUserLocaleInfo(profile?.country);
    api
      .suggestMealSwaps({
        locale: {
          countryCode: locale.countryCode,
          currencySymbol: locale.currencySymbol,
          isIndianRegion: locale.isIndianRegion,
        },
        dietaryPreference: target.kind === "veg" ? "vegetarian" : (plan.dietaryPreference ?? "none"),
        culinaryPreference: (plan.culinaryPreference ?? profile?.culinaryPreference) as CulinaryPreference | undefined,
        allergies: (plan.allergies ?? []).filter((a) => a !== "none"),
        monthlyBudget: plan.monthlyBudget ?? "moderate",
        profile,
        meal: target.meal,
        slotIndex: target.index,
        mealsPerDay: target.mealsPerDay,
        // The user's dislikes, plus foods offered in earlier rounds.
        avoidFoods: [...(profile?.dislikedFoods ?? []), ...offered],
      })
      .then((found) => {
        if (cancelled) return;
        setAlternatives(found);
        setSelected(found[0]?.id ?? null);
        setLoad({ state: "done" });
      })
      .catch(() => {
        if (!cancelled) setLoad({ state: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [target, plan, profile, offered, attempt]);

  const showOthers = () => {
    setOffered((prev) => [...prev, ...alternatives.flatMap((a) => a.foods.map((f) => f.name))]);
  };

  const chosen = alternatives.find((a) => a.id === selected);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="title2">{t("dietPlan.swapTitle")}</Text>
          <Text variant="subhead" tone="textSecondary" numberOfLines={2}>
            {t("dietPlan.swapSubtitle", { name: target.meal.name, kcal: target.meal.totalCalories })}
          </Text>
        </View>
        <PressableScale hitSlop={8} onPress={onClose} accessibilityLabel={t("common.close")}>
          <XIcon size={22} color={color("text")} />
        </PressableScale>
      </View>

      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {load.state === "loading" ? (
          <ActivityIndicator style={styles.status} color={color("textSecondary")} />
        ) : load.state === "error" ? (
          <View style={styles.status}>
            <Text variant="body" tone="textSecondary" style={styles.center}>
              {t("dietPlan.swapFailed")}
            </Text>
            <Button variant="secondary" size="sm" onPress={() => { setAttempt((n) => n + 1); }}>
              {t("dietPlan.tryAgain")}
            </Button>
          </View>
        ) : alternatives.length === 0 ? (
          <Text variant="body" tone="textSecondary" style={[styles.status, styles.center]}>
            {t("dietPlan.swapNone")}
          </Text>
        ) : (
          alternatives.map((alt) => {
            const isSelected = alt.id === selected;
            const kcalDiff = alt.totalCalories - target.meal.totalCalories;
            const proteinDiff = Math.round((alt.totalMacros?.protein ?? 0) - (target.meal.totalMacros?.protein ?? 0));
            return (
              <PressableScale
                key={alt.id}
                onPress={() => {
                  haptic.selection();
                  setSelected(alt.id ?? null);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
              >
                <Surface
                  style={[
                    styles.option,
                    { borderColor: isSelected ? color("accent") : "transparent" },
                  ]}
                >
                  <View style={styles.optionHeader}>
                    <Text variant="headline" style={styles.flex}>
                      {alt.name}
                    </Text>
                    {isSelected ? <CheckIcon size={18} strokeWidth={2.5} color={color("accent")} /> : null}
                  </View>
                  <Text variant="caption" tone="textSecondary" numeric>
                    {alt.totalCalories} kcal ({signed(kcalDiff)}) · {Math.round(alt.totalMacros?.protein ?? 0)}g P ({signed(proteinDiff)}) ·{" "}
                    {Math.round(alt.totalMacros?.carbs ?? 0)}g C · {Math.round(alt.totalMacros?.fat ?? 0)}g F
                  </Text>
                  {alt.foods.map((food, i) => (
                    <View key={`${food.name}-${i}`} style={styles.food}>
                      <Text variant="subhead" style={styles.flex} numberOfLines={1}>
                        {food.name}
                      </Text>
                      <Text variant="subhead" tone="textSecondary" numeric>
                        {formatAmount(food.name, food.grams, t)}
                      </Text>
                    </View>
                  ))}
                </Surface>
              </PressableScale>
            );
          })
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button variant="outline" onPress={showOthers} disabled={load.state === "loading"}>
          <View style={styles.inline}>
            <RefreshCwIcon size={16} color={color("text")} />
            <Text variant="headline">{t("dietPlan.showOthers")}</Text>
          </View>
        </Button>
        <Button
          onPress={() => {
            if (chosen) onChoose(target, chosen);
          }}
          disabled={!chosen || load.state !== "done"}
        >
          {t("dietPlan.useThisMeal")}
        </Button>
      </View>
    </View>
  );
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: space.lg,
    gap: space.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  list: {
    gap: space.md,
    paddingBottom: space.lg,
  },
  status: {
    marginTop: space["2xl"],
    alignItems: "center",
    gap: space.md,
  },
  center: {
    textAlign: "center",
  },
  option: {
    gap: space.sm,
    borderWidth: 2,
    borderRadius: radius.lg,
  },
  optionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  food: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  footer: {
    gap: space.sm,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
});
