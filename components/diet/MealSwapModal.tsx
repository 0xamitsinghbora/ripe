import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { CheckIcon, RefreshCwIcon, UtensilsIcon, XIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorBanner from "@/components/ui/ErrorBanner";
import PressableScale from "@/components/ui/PressableScale";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import FullScreenModal from "@/components/workout/ui/FullScreenModal";
import { mealSwapsFor } from "@/lib/mealPlan/planSource";
import { useRecipes } from "@/lib/db/hooks";
import { recipeToPlanMeal } from "@/lib/db/repositories/recipeRepository";
import { useTranslation } from "@/lib/i18n";
import { formatAmount } from "@/lib/food/formatAmount";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { getUserLocaleInfo } from "@/lib/units/localization";
import type { ProfileData } from "@/lib/db/types";
import type { CulinaryPreference, DietPlan, DietPlanMeal } from "@/shared/plans";
import { dietOfDay, planDayAt, type PlanDayKind, type PlanDayRef } from "@/lib/mealPlan/planDay";
import useFoodName from "@/lib/mealPlan/useFoodName";

export type SwapTarget = {
  meal: DietPlanMeal;
  index: number;
  /** The plan day the meal is on. */
  ref: PlanDayRef;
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
 * already offered. Below them, the user's saved recipes (same slot first).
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
          key={`${String(shown.ref)}-${shown.index}-${shown.meal.id ?? shown.meal.name}`}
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
  const foodName = useFoodName();
  const { color } = useColors();
  const [alternatives, setAlternatives] = useState<DietPlanMeal[]>([]);
  /** Foods offered in earlier rounds, left out of the next. */
  const [offered, setOffered] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const recipes = useRecipes();
  // Saved recipes for this slot first; each at one serving.
  const saved = useMemo(
    () =>
      recipes
        .map(recipeToPlanMeal)
        .sort((a, b) => Number(b.mealType === target.meal.mealType) - Number(a.mealType === target.meal.mealType)),
    [recipes, target.meal.mealType]
  );

  useEffect(() => {
    let cancelled = false;
    setLoad({ state: "loading" });
    const locale = getUserLocaleInfo(profile?.country);
    mealSwapsFor({
      locale: {
        countryCode: locale.countryCode,
        currencySymbol: locale.currencySymbol,
        isIndianRegion: locale.isIndianRegion,
      },
      // A fast keeps the plan's diet; the server narrows it to vrat foods.
      dietaryPreference: target.kind === "vrat" ? (plan.dietaryPreference ?? "none") : dietOfDay(plan, target.kind),
      ...(target.kind === "vrat" ? { fast: "vrat" as const } : {}),
      culinaryPreference: (plan.culinaryPreference ?? profile?.culinaryPreference) as CulinaryPreference | undefined,
      allergies: (plan.allergies ?? []).filter((a) => a !== "none"),
      monthlyBudget: plan.monthlyBudget ?? "moderate",
      profile,
      meal: target.meal,
      slotIndex: target.index,
      mealsPerDay: target.mealsPerDay,
      // Weekend meals get the user's weekend minutes.
      ...(target.ref === "vrat" ? {} : { weekday: target.ref }),
      // The user's dislikes, plus foods offered in earlier rounds.
      avoidFoods: [...(profile?.dislikedFoods ?? []), ...offered],
      // The day's other meals, so a swap doesn't repeat one of them.
      dayFoods: planDayAt(plan, target.ref).meals
        .filter((_, i) => i !== target.index)
        .flatMap((m) => m.foods.map((f) => f.name)),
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

  const chosen = [...alternatives, ...saved].find((a) => a.id === selected);

  const option = (alt: DietPlanMeal) => {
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
        <Surface style={[styles.option, { borderColor: isSelected ? color("accent") : "transparent" }]}>
          {alt.swapCategory ? (
            <Text variant="caption" tone="accent" weight="600">
              {t(`dietPlan.swapCategory.${alt.swapCategory}`)}
            </Text>
          ) : null}
          <View style={styles.optionHeader}>
            <Text variant="headline" style={styles.flex} numberOfLines={2} ellipsizeMode="tail">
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
              <Text variant="subhead" style={styles.flex} numberOfLines={1} ellipsizeMode="tail">
                {foodName(food.name)}
              </Text>
              <Text variant="subhead" tone="textSecondary" numeric numberOfLines={1} ellipsizeMode="tail" style={styles.foodAmount}>
                {formatAmount(food.name, food.grams, t)}
              </Text>
            </View>
          ))}
        </Surface>
      </PressableScale>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="title2">{t("dietPlan.swapTitle")}</Text>
          <Text variant="subhead" tone="textSecondary" numberOfLines={2}>
            {t("dietPlan.swapSubtitle", { name: target.meal.name, kcal: target.meal.totalCalories })}
          </Text>
        </View>
        <PressableScale hitSlop={8} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("common.close")} style={styles.closeBtn}>
          <XIcon size={22} color={color("text")} />
        </PressableScale>
      </View>

      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {load.state === "loading" ? (
          <View style={styles.skeletonList}>
            {[0, 1, 2].map((idx) => (
              <Surface key={idx} style={styles.option}>
                <Skeleton style={{ height: 12, width: 92 }} />
                <Skeleton style={{ height: 18, width: "68%" }} />
                <Skeleton style={{ height: 12, width: "86%" }} />
                <View style={styles.food}>
                  <Skeleton style={{ height: 14, width: "52%" }} />
                  <View style={styles.flex} />
                  <Skeleton style={{ height: 14, width: 48 }} />
                </View>
                <View style={styles.food}>
                  <Skeleton style={{ height: 14, width: "44%" }} />
                  <View style={styles.flex} />
                  <Skeleton style={{ height: 14, width: 42 }} />
                </View>
              </Surface>
            ))}
          </View>
        ) : load.state === "error" ? (
          <ErrorBanner
            message={t("dietPlan.swapFailed")}
            actionLabel={t("dietPlan.tryAgain")}
            onAction={() => {
              setAttempt((n) => n + 1);
            }}
            style={styles.statusBanner}
          />
        ) : alternatives.length === 0 ? (
          <EmptyState
            icon={UtensilsIcon}
            title={t("dietPlan.swapNoneTitle")}
            message={t("dietPlan.swapNone")}
            actionLabel={offered.length > 0 ? t("dietPlan.resetFilters") : t("dietPlan.tryAgain")}
            onAction={() => {
              if (offered.length > 0) setOffered([]);
              else setAttempt((n) => n + 1);
            }}
          />
        ) : (
          alternatives.map(option)
        )}
        {saved.length > 0 ? (
          <>
            <Text variant="headline" style={styles.sectionTitle}>
              {t("recipes.myRecipes")}
            </Text>
            {saved.map(option)}
          </>
        ) : null}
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
          disabled={!chosen}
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
    minWidth: 0,
  },
  closeBtn: {
    flexShrink: 0,
  },
  list: {
    gap: space.md,
    paddingBottom: space.lg,
  },
  skeletonList: {
    gap: space.md,
  },
  statusBanner: {
    marginTop: space.md,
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
  foodAmount: {
    flexShrink: 1,
    maxWidth: "42%",
    textAlign: "right",
  },
  footer: {
    gap: space.sm,
  },
  sectionTitle: {
    marginTop: space.md,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
});
