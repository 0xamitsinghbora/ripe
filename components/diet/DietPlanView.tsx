import React, { useState } from "react";
import { proteinGapNote } from "@/lib/mealPlan/proteinGap";
import { type Href, useRouter } from "expo-router";
import { Share, StyleSheet, View } from "react-native";
import { eatPlanMealWithFeedback } from "@/components/mealPlan/eatPlanMeal";
import { WEEKDAY_NAMES } from "@/components/mealPlan/planOptions";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Skeleton from "@/components/ui/Skeleton";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { useAllMeals, usePlanDay, useProfile } from "@/lib/db/hooks";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { clearPlanMeal } from "@/lib/db/repositories/planLogRepository";
import { rememberPlanMealOutcome } from "@/lib/food/personal";
import { rebalanceDay } from "@/lib/mealPlan/rebalance";
import {
  CalendarDaysIcon,
  CheckIcon,
  ChevronRightIcon,
  EllipsisIcon,
  MoonStarIcon,
  RefreshCwIcon,
  ShoppingBasketIcon,
  UsersIcon,
  XIcon,
} from "lucide-react-native";
import Popover, { type PopoverOption } from "@/components/ui/Popover";
import PressableScale from "@/components/ui/PressableScale";
import ListRow from "@/components/ui/ListRow";
import { buildHouseholdCookBrief, formatHouseholdCookText } from "@/shared/plans/household";
import { DAYS_PER_MONTH } from "@/shared/math";
import {
  dayKey,
  dietOfDay,
  planDayRefFor,
  planMealKey,
  replacePlanMeal,
  withNavratriMode,
  withFastingDate,
  type PlanDayKind,
  type PlanDayRef,
} from "@/lib/mealPlan/planDay";
import { kitchenRestricts } from "@/shared/plans/kitchen";
import { generateFastingDay } from "@/lib/mealPlan/generateMealPlan";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
import DietMealRow from "./DietMealRow";
import useColors from "@/lib/ui/useColors";
import MealSwapModal, { type SwapTarget } from "./MealSwapModal";
import { formatCurrency } from "@/lib/units/localization";
import logError from "@/lib/utils/logError";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";

type Props = {
  plan: DietPlan;
  /** On the Diet tab the day's title is the screen's title: drawn larger. */
  screenTitle?: boolean;
};

const NUTRITION = "/app/(mealPlan)/nutrition" as Href;
const GENERATE = "/app/(mealPlan)/generate" as Href;
const SHOPPING = "/app/(mealPlan)/shopping" as Href;

/**
 * An active meal plan: editorial serif title with shopping & menu pills,
 * Diet-accented nutrition summary bento card, mode chips, and the day's meals.
 */
export default function DietPlanView({ plan, screenTitle }: Props) {
  const { color } = useColors();
  const router = useRouter();
  const profile = useProfile();
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);
  const [fastingOpen, setFastingOpen] = useState(false);
  const [weekOpen, setWeekOpen] = useState(false);

  const today = new Date();
  const todayKey = dayKey(today);
  const todayLog = usePlanDay(todayKey);
  const meals = useAllMeals();
  const statusOf = (key: string) => {
    const mark = todayLog[key];
    if (mark?.status !== "eaten" || !mark.mealId) return mark?.status;
    return meals.some((m) => m.id === mark.mealId && m.status !== "deleted") ? "eaten" : undefined;
  };

  const todayRef = planDayRefFor(plan, today);
  const fasting = todayRef === "fasting";
  const [shownWeekday, setShownWeekday] = useState<number>();
  const ref: PlanDayRef = fasting ? "fasting" : (shownWeekday ?? today.getDay());
  const isToday = ref === todayRef;
  const { day, targetMacros } = usePlanDayNutrition(plan, today, ref);
  const kind = day.kind;
  const kindLabels: Record<PlanDayKind, string> = {
    main: "Non-veg day",
    veg: "Vegetarian day",
    fasting: "Fasting day",
  };
  const hasVegDays = plan.days.some((d) => d.veg);
  const isWeek = plan.days.length === 7;
  const [makingFasting, setMakingFasting] = useState(false);
  const [fastingError, setFastingError] = useState<{ message: string; kind: "fasting" | "navratri" } | null>(null);
  const updateFastingPlan = async (
    fastKind: "fasting" | "navratri",
    on: boolean,
    apply: (p: DietPlan, d: Date, v: boolean) => DietPlan
  ) => {
    setFastingError(null);
    if (!on || plan.fastingDay) {
      saveActiveMealPlan(apply(plan, today, on));
      haptic.selection();
      return;
    }
    setMakingFasting(true);
    try {
      const fastingDay = await generateFastingDay(plan, profile.data);
      saveActiveMealPlan(apply({ ...plan, fastingDay }, today, true));
      haptic.success();
    } catch (error) {
      logError(`${fastKind} generation failed`, error);
      setFastingError({ message: "Couldn't make fasting meals. Check your connection and try again.", kind: fastKind });
    } finally {
      setMakingFasting(false);
    }
  };
  const setFasting = (on: boolean) => updateFastingPlan("fasting", on, withFastingDate);
  const setNavratri = (on: boolean) => updateFastingPlan("navratri", on, withNavratriMode);
  const planTargets = {
    calories: Math.round(macrosToKcal(targetMacros)),
    protein: targetMacros.protein,
    carbs: targetMacros.carbs,
    fat: targetMacros.fat,
  };

  const subtitle = hasVegDays || fasting ? kindLabels[kind] : "";

  const overBudget = plan.budgetAnalysis?.overBudget;
  const overBudgetNote = overBudget
    ? `This plan costs about ${formatCurrency(overBudget.dailyCost * DAYS_PER_MONTH)} a month, more than your ${formatCurrency(overBudget.dailyBudget * DAYS_PER_MONTH)}. It's the cheapest way we found to reach your protein and calories.`
    : undefined;

  const travel = profile.data?.travel;
  const noKitchen =
    (travel?.active === true && travel.foodSetup !== "kitchen") ||
    kitchenRestricts(profile.data?.kitchenAppliances);
  const proteinNote = proteinGapNote({
    have: day.totalMacros.protein,
    target: targetMacros.protein,
    mealCount: day.meals.length,
    diet: dietOfDay(plan, kind),
    isFasting: kind === "fasting",
    noKitchen,
  });

  const keys = day.meals.map((meal, index) => planMealKey(meal, index));

  const eatenKcal = meals
    .filter((m) => m.status === "done" && dayKey(new Date(m.createdAt)) === todayKey)
    .reduce((sum, m) => sum + (m.totalMacros?.calories ?? 0), 0);
  const rebalanced = isToday
    ? rebalanceDay({
        meals: day.meals,
        isAhead: (index) => statusOf(keys[index]) === undefined,
        eatenKcal,
        targetKcal: planTargets.calories,
      })
    : { meals: day.meals, scale: 1 };
  const shownMeals = rebalanced.meals;
  const rebalanceNote =
    rebalanced.scale === 1
      ? undefined
      : rebalanced.scale < 1
        ? "Trimmed remaining meals to fit what you've logged today."
        : "Adjusted remaining meals to help hit today's targets.";

  const eatenCount = isToday ? keys.filter((k) => statusOf(k) === "eaten").length : 0;

  const eat = (meal: DietPlanMeal, key: string) => {
    eatPlanMealWithFeedback(key, meal);
  };

  const chooseSwap = (target: SwapTarget, meal: DietPlanMeal) => {
    const oldNames = new Set(target.meal.foods.map((f) => f.name));
    const newNames = new Set(meal.foods.map((f) => f.name));
    const tags = [...(target.meal.flavors ?? []), ...(target.meal.textures ?? [])];
    rememberPlanMealOutcome([...oldNames].filter((n) => !newNames.has(n)), "swappedOut", tags);
    rememberPlanMealOutcome([...newNames].filter((n) => !oldNames.has(n)), "swappedIn");
    saveActiveMealPlan(
      replacePlanMeal(plan, target.ref, target.index, {
        ...meal,
        mealType: target.meal.mealType ?? meal.mealType,
      })
    );
    setSwapTarget(null);
    haptic.success();
    Toast.show({
      text: `Swapped in ${meal.name}`,
      variant: "success",
    });
  };

  const partner = profile.data?.household?.enabled ? profile.data.household.partner : undefined;
  const menu: PopoverOption[] = [
    ...(isWeek && !fasting
      ? [{ Icon: CalendarDaysIcon, text: "This week's plan", onPress: () => { setWeekOpen(true); } }]
      : []),
    { Icon: MoonStarIcon, text: "Fasting", onPress: () => { setFastingOpen(true); } },
    ...(partner
      ? [{
          Icon: UsersIcon,
          text: "Share cook brief",
          onPress: () => {
            const brief = buildHouseholdCookBrief(
              shownMeals,
              plan.dietaryPreference,
              plan.allergies,
              planTargets.calories,
              partner
            );
            void Share.share({ message: formatHouseholdCookText(brief) });
          },
        }]
      : []),
    { Icon: RefreshCwIcon, text: "Regenerate plan", onPress: () => { router.push(GENERATE); } },
  ];

  const modes: {
    key: string;
    Icon: typeof MoonStarIcon;
    label: string;
    a11y: string;
    removable?: boolean;
    onPress: () => void;
  }[] = [
    ...(plan.navratriActive
      ? [{ key: "navratri", Icon: MoonStarIcon, label: "Navratri fasting", a11y: "9-day Navratri fasting mode", onPress: () => { setFastingOpen(true); } }]
      : fasting
        ? [{
            key: "fasting",
            Icon: MoonStarIcon,
            label: "Fasting today",
            a11y: "End today's fast",
            removable: true,
            onPress: () => { void setFasting(false); },
          }]
        : []),
    ...(!isToday && !fasting
      ? [{
          key: "day",
          Icon: CalendarDaysIcon,
          label: WEEKDAY_NAMES[ref === "fasting" ? 0 : ref],
          a11y: "Back to today",
          removable: true,
          onPress: () => { setShownWeekday(undefined); },
        }]
      : []),
  ];

  const macroKcalTotal =
    day.totalMacros.protein * 4 + day.totalMacros.carbs * 4 + day.totalMacros.fat * 9;
  const macroSegments = [
    { key: "p", kcal: day.totalMacros.protein * 4, tint: color("protein") },
    { key: "c", kcal: day.totalMacros.carbs * 4, tint: color("carbs") },
    { key: "f", kcal: day.totalMacros.fat * 9, tint: color("fat") },
  ];

  return (
    <>
      <View style={styles.section}>
        <View style={[styles.sectionHeader, screenTitle ? styles.screenHeader : null]}>
          <View style={styles.titleRow}>
            <View style={styles.flex}>
              <Title
                variant={screenTitle ? "title1" : "title2"}
                serif
                numberOfLines={1}
              >
                {isToday
                  ? "Today's meals"
                  : `${WEEKDAY_NAMES[ref === "fasting" ? 0 : ref]}'s meals`}
              </Title>
            </View>
            <View style={styles.actions}>
              <PressableScale
                feedback="light"
                accessibilityRole="button"
                accessibilityLabel="Shopping list"
                onPress={() => {
                  router.push(SHOPPING);
                }}
                style={[
                  styles.actionBtn,
                  { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
                ]}
              >
                <ShoppingBasketIcon size={19} strokeWidth={1.85} color={color("text")} />
              </PressableScale>
              <Popover
                width={220}
                options={menu}
                trigger={
                  <PressableScale
                    feedback="light"
                    accessibilityRole="button"
                    accessibilityLabel="More options"
                    style={[
                      styles.actionBtn,
                      { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
                    ]}
                  >
                    <EllipsisIcon size={19} strokeWidth={1.85} color={color("text")} />
                  </PressableScale>
                }
              />
            </View>
          </View>

          <PressableScale
            feedback="selection"
            scaleTo={0.99}
            accessibilityRole="button"
            accessibilityLabel="Nutrition breakdown"
            onPress={() => {
              router.push(NUTRITION);
            }}
          >
            <Surface padding="md" style={styles.summaryCard}>
              <View style={styles.summaryTop}>
                <View style={[styles.dietPill, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
                  <Text variant="overline" color={color("diet")}>
                    {subtitle || "Diet plan"}
                  </Text>
                </View>
                <View style={styles.summaryRight}>
                  {isToday && day.meals.length > 0 ? (
                    <Text variant="caption" tone="textSecondary" numeric>
                      {`${eatenCount}/${day.meals.length} eaten`}
                    </Text>
                  ) : null}
                  <View style={styles.nutrientsHint}>
                    <Text variant="caption" weight="600" tone="textSecondary">
                      Nutrients
                    </Text>
                    <ChevronRightIcon size={14} strokeWidth={2} color={color("textTertiary")} />
                  </View>
                </View>
              </View>

              <View style={styles.totalsValueRow}>
                <Text variant="title2" numeric numberOfLines={1} style={styles.flexShrink}>
                  {Math.round(day.totalCalories).toLocaleString()}
                  <Text variant="subhead" tone="textSecondary" numeric>
                    {" kcal"}
                  </Text>
                </Text>
                <View style={styles.macroPills}>
                  <Text variant="caption" weight="600" tone="protein" numeric>
                    {`${Math.round(day.totalMacros.protein)}g P`}
                  </Text>
                  <Text variant="caption" tone="textTertiary">
                    ·
                  </Text>
                  <Text variant="caption" weight="600" tone="carbs" numeric>
                    {`${Math.round(day.totalMacros.carbs)}g C`}
                  </Text>
                  <Text variant="caption" tone="textTertiary">
                    ·
                  </Text>
                  <Text variant="caption" weight="600" tone="fat" numeric>
                    {`${Math.round(day.totalMacros.fat)}g F`}
                  </Text>
                </View>
              </View>

              <View style={[styles.macroTrack, { backgroundColor: color("fill") }]}>
                {macroKcalTotal > 0
                  ? macroSegments
                      .filter((seg) => seg.kcal > 0)
                      .map((seg) => (
                        <View
                          key={seg.key}
                          style={{
                            width: `${(seg.kcal / macroKcalTotal) * 100}%`,
                            backgroundColor: seg.tint,
                          }}
                        />
                      ))
                  : null}
              </View>
            </Surface>
          </PressableScale>

          {[overBudgetNote, proteinNote].map((note) =>
            note ? (
              <View
                key={note}
                style={[styles.noteCard, continuousCurve, { backgroundColor: color("warning", 0.14) }]}
              >
                <Text variant="subhead" tone="warning">
                  {note}
                </Text>
              </View>
            ) : null
          )}
          {rebalanceNote ? (
            <View style={[styles.noteCard, continuousCurve, { backgroundColor: color("diet", 0.12) }]}>
              <Text variant="subhead" tone="diet">
                {rebalanceNote}
              </Text>
            </View>
          ) : null}

          {modes.length > 0 ? (
            <View style={styles.chips}>
              {modes.map((m) => (
                <PressableScale
                  key={m.key}
                  feedback="selection"
                  accessibilityRole="button"
                  accessibilityLabel={m.a11y}
                  onPress={m.onPress}
                  style={[
                    styles.chip,
                    continuousCurve,
                    { backgroundColor: color("diet", 0.14), borderColor: color("diet", 0.35) },
                  ]}
                >
                  <m.Icon size={14} strokeWidth={2.25} color={color("diet")} />
                  <Text variant="subhead" weight="600" tone="diet" numberOfLines={1}>
                    {m.label}
                  </Text>
                  {m.removable ? <XIcon size={14} strokeWidth={2.25} color={color("diet")} /> : null}
                </PressableScale>
              ))}
            </View>
          ) : null}
        </View>

        <ListSection>
          {shownMeals.map((meal, index) => {
            const key = keys[index];
            return (
              <DietMealRow
                key={key}
                meal={meal}
                index={index}
                status={isToday ? statusOf(key) : undefined}
                onEat={
                  isToday
                    ? () => {
                        eat(meal, key);
                      }
                    : undefined
                }
                onUndo={() => {
                  clearPlanMeal(key);
                  haptic.selection();
                }}
                onRecipe={() => {
                  router.push({
                    pathname: "/app/(mealPlan)/recipe",
                    params: { day: String(day.ref), index: String(index) },
                  });
                }}
                onSwap={() => {
                  setSwapTarget({
                    meal: day.meals[index],
                    index,
                    ref: day.ref,
                    kind: day.kind,
                    mealsPerDay: day.meals.length,
                  });
                }}
              />
            );
          })}
        </ListSection>
      </View>

      {fastingError && !fastingOpen ? (
        <ErrorBanner
          message={fastingError.message}
          actionLabel="Try again"
          onAction={() => {
            void (fastingError.kind === "navratri" ? setNavratri(true) : setFasting(true));
          }}
          onDismiss={() => {
            setFastingError(null);
          }}
        />
      ) : null}

      {isWeek ? (
        <ModalSheet
          visible={weekOpen}
          onClose={() => {
            setWeekOpen(false);
          }}
          style={styles.sheet}
        >
          <Title variant="title2" serif>
            This week’s plan
          </Title>
          <ListSection>
            {[1, 2, 3, 4, 5, 6, 0].map((weekday) => {
              const shown = ref === weekday;
              const tags = [
                ...(weekday === today.getDay() ? ["Today"] : []),
                ...(hasVegDays ? [plan.days[weekday]?.veg ? kindLabels.veg : kindLabels.main] : []),
              ];
              return (
                <ListRow
                  key={weekday}
                  title={WEEKDAY_NAMES[weekday]}
                  subtitle={tags.length > 0 ? tags.join(" · ") : undefined}
                  trailing={shown ? <CheckIcon size={20} strokeWidth={2.25} color={color("diet")} /> : undefined}
                  onPress={() => {
                    haptic.selection();
                    setShownWeekday(weekday === today.getDay() ? undefined : weekday);
                    setWeekOpen(false);
                  }}
                />
              );
            })}
          </ListSection>
        </ModalSheet>
      ) : null}

      <ModalSheet
        visible={fastingOpen}
        onClose={() => {
          setFastingOpen(false);
        }}
        style={styles.sheet}
      >
        <Title variant="title2" serif>
          Fasting
        </Title>
        <ListSection>
          <ListRow
            title="Fasting today"
            subtitle={makingFasting ? "Making your fasting meals…" : "Fasting foods only: no grains, pulses, onion or garlic"}
            trailing={
              makingFasting ? (
                <Skeleton style={styles.fastingSkeleton} />
              ) : (
                <Switch
                  value={fasting}
                  disabled={makingFasting}
                  onValueChange={(on) => void setFasting(on)}
                  accessibilityLabel="Fasting today"
                />
              )
            }
          />
          <ListRow
            title="9-day Navratri fasting mode"
            subtitle="Serve fasting-safe meals across 9 continuous days, then restore your regular diet automatically."
            trailing={
              makingFasting ? (
                <Skeleton style={styles.fastingSkeleton} />
              ) : (
                <Switch
                  value={plan.navratriActive === true}
                  disabled={makingFasting}
                  onValueChange={(on) => void setNavratri(on)}
                  accessibilityLabel="9-day Navratri fasting mode"
                />
              )
            }
          />
        </ListSection>
        {fastingError ? (
          <ErrorBanner
            message={fastingError.message}
            actionLabel="Try again"
            onAction={() => {
              void (fastingError.kind === "navratri" ? setNavratri(true) : setFasting(true));
            }}
            onDismiss={() => {
              setFastingError(null);
            }}
          />
        ) : null}
      </ModalSheet>

      <MealSwapModal
        plan={plan}
        profile={profile.data}
        target={swapTarget}
        onClose={() => {
          setSwapTarget(null);
        }}
        onChoose={chooseSwap}
        onSomethingElse={() => {
          const kcal = swapTarget ? String(Math.round(swapTarget.meal.totalCalories)) : undefined;
          setSwapTarget(null);
          router.push({ pathname: "/app/(mealPlan)/craving", params: kcal ? { kcal } : {} });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  sectionHeader: {
    gap: space.sm,
  },
  screenHeader: {
    paddingTop: space.xs,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  flexShrink: {
    flexShrink: 1,
  },
  actions: {
    flexDirection: "row",
    flexShrink: 0,
    gap: space.sm,
  },
  actionBtn: {
    width: minTouch - 6,
    height: minTouch - 6,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryCard: {
    gap: space.sm,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  dietPill: {
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  summaryRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  nutrientsHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  totalsValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: space.sm,
  },
  macroPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  macroTrack: {
    height: 6,
    borderRadius: radius.full,
    overflow: "hidden",
    flexDirection: "row",
    gap: 2,
  },
  noteCard: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    minHeight: 32,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheet: {
    gap: space.md,
  },
  fastingSkeleton: {
    width: 48,
    height: 28,
    borderRadius: radius.full,
  },
});
