import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { CheckIcon, ChevronRightIcon, RefreshCwIcon, SearchIcon, UtensilsIcon, XIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorBanner from "@/components/ui/ErrorBanner";
import PressableScale from "@/components/ui/PressableScale";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import FullScreenModal from "@/components/ui/FullScreenModal";
import { mealSwapsFor } from "@/lib/mealPlan/planSource";
import { useRecipes } from "@/lib/db/hooks";
import { recipeToPlanMeal } from "@/lib/db/repositories/recipeRepository";
import { formatAmount } from "@/lib/food/formatAmount";
import { haptic } from "@/lib/ui/haptics";
import { trackEvent } from "@/lib/analytics";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import Title from "@/components/ui/Title";
import useColors from "@/lib/ui/useColors";
import { getUserLocaleInfo } from "@/lib/units/localization";
import type { ProfileData } from "@/shared/domain";
import { profileForTravel } from "@/shared/plans/travel";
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

const SWAP_CATEGORY_LABELS: Record<string, string> = {
  same_groceries: "Same groceries",
  different_cuisine: "Different cuisine",
  lazy_backup: "5-min lazy backup",
};

type Props = {
  plan: DietPlan;
  profile?: ProfileData;
  target: SwapTarget | null;
  onClose: () => void;
  onChoose: (target: SwapTarget, meal: DietPlanMeal) => void;
  /** None of these: type a craving or paste a recipe link instead. */
  onSomethingElse?: () => void;
};

type Load = { state: "loading" } | { state: "error" } | { state: "done" };

/**
 * Offers meals that could take a planned meal's place: same slot and diet,
 * about the same calories. "Show others" asks again without the foods
 * already offered. Below them, the user's saved recipes (same slot first).
 */
export default function MealSwapModal({ plan, profile, target, onClose, onChoose, onSomethingElse }: Props) {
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
          onSomethingElse={onSomethingElse}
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
  onSomethingElse,
}: Omit<Props, "target"> & { target: SwapTarget }) {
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
    const locale = getUserLocaleInfo();
    mealSwapsFor({
      locale: {
        countryCode: locale.countryCode,
        currencySymbol: locale.currencySymbol,
        isIndianRegion: locale.isIndianRegion,
      },
      // A fast keeps the plan's diet; the server narrows it to fasting foods.
      dietaryPreference: target.kind === "fasting" ? (plan.dietaryPreference ?? "none") : dietOfDay(plan, target.kind),
      ...(target.kind === "fasting" ? { fast: "fasting" as const } : {}),
      culinaryPreference: (plan.culinaryPreference ?? profile?.culinaryPreference) as CulinaryPreference | undefined,
      allergies: (plan.allergies ?? []).filter((a) => a !== "none"),
      monthlyBudget: plan.monthlyBudget ?? "moderate",
      profile: profile?.travel?.active ? profileForTravel(profile, profile.travel) : profile,
      meal: target.meal,
      slotIndex: target.index,
      mealsPerDay: target.mealsPerDay,
      // Weekend meals get the user's weekend minutes.
      ...(target.ref === "fasting" ? {} : { weekday: target.ref }),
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
                <Surface
          style={[
            styles.option,
            {
              borderColor: isSelected ? color("diet") : color("border", 0.55),
            },
          ]}
        >
          {alt.swapCategory ? (
            <View style={[styles.categoryPill, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
              <Text variant="overline" tone="diet">
                {SWAP_CATEGORY_LABELS[alt.swapCategory] ?? alt.swapCategory}
              </Text>
            </View>
          ) : null}
          <View style={styles.optionHeader}>
            <Text variant="headline" style={styles.flex} numberOfLines={2} ellipsizeMode="tail">
              {alt.name}
            </Text>
            {isSelected ? <CheckIcon size={18} strokeWidth={2.5} color={color("diet")} /> : null}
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
                {formatAmount(food.name, food.grams)}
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
          <Title variant="title1" serif>
            Swap this meal
          </Title>
          <Text variant="subhead" tone="textSecondary" numberOfLines={2}>
            {`Instead of ${target.meal.name} · about ${target.meal.totalCalories} kcal, same diet`}
          </Text>
        </View>
        <PressableScale
          hitSlop={8}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={[styles.closeBtn, { backgroundColor: color("surface"), borderColor: color("border", 0.65) }]}
        >
          <XIcon size={20} color={color("text")} />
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
            message="Couldn't find other meals right now. Check your connection."
            actionLabel="Try again"
            onAction={() => {
              setAttempt((n) => n + 1);
            }}
            style={styles.statusBanner}
          />
        ) : alternatives.length === 0 ? (
          <EmptyState
            icon={UtensilsIcon}
            title="No matching meals found"
            message="No other meals fit this slot with your diet and allergies."
            actionLabel={offered.length > 0 ? "Show previous options" : "Try again"}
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
              My recipes
            </Text>
            {saved.map(option)}
          </>
        ) : null}
        {onSomethingElse ? (
          <PressableScale
            feedback="selection"
            accessibilityRole="button"
            accessibilityLabel="Something else in mind?"
            onPress={onSomethingElse}
          >
            <Surface style={styles.elseRow}>
              <View style={[styles.elseIcon, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
                <SearchIcon size={18} strokeWidth={1.9} color={color("diet")} />
              </View>
              <View style={styles.flex}>
                <Text variant="headline">Something else in mind?</Text>
                <Text variant="subhead" tone="textSecondary">
                  Type a dish or paste a recipe link
                </Text>
              </View>
              <ChevronRightIcon size={18} color={color("textTertiary")} />
            </Surface>
          </PressableScale>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Button
          variant="outline"
          icon={<RefreshCwIcon size={16} color={color("text")} />}
          onPress={showOthers}
          disabled={load.state === "loading"}
        >
          Show others
        </Button>
        <Button
          onPress={() => {
            if (chosen) {
              trackEvent("meal_swapped", { meal_type: chosen.mealType ?? target.meal.mealType });
              onChoose(target, chosen);
            }
          }}
          disabled={!chosen}
        >
          Use this meal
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
    width: 38,
    height: 38,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryPill: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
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
  elseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderRadius: radius.lg,
    marginTop: space.sm,
  },
  elseIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
