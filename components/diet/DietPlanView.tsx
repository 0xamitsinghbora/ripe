import React, { useState } from "react";
import { proteinGap } from "@/lib/mealPlan/proteinGap";
import { type Href, useRouter } from "expo-router";
import { Share, StyleSheet, View } from "react-native";
import { eatPlanMealWithFeedback } from "@/components/mealPlan/eatPlanMeal";
import { WEEKDAY_NAMES } from "@/components/mealPlan/planOptions";
import ListSection from "@/components/ui/ListSection";
import Switch from "@/components/ui/Switch";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Skeleton from "@/components/ui/Skeleton";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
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
  PlaneIcon,
  RefreshCwIcon,
  ShoppingBasketIcon,
  UsersIcon,
  XIcon,
} from "lucide-react-native";
import Popover, { type PopoverOption } from "@/components/ui/Popover";
import PressableScale from "@/components/ui/PressableScale";
import ListRow from "@/components/ui/ListRow";
import TravelSheet from "@/components/travel/TravelSheet";
import { buildHouseholdCookBrief, formatHouseholdCookText } from "@/shared/plans/household";
import { DAYS_PER_MONTH } from "@/shared/math";
import {
  dayKey,
  planDayRefFor,
  planMealKey,
  replacePlanMeal,
  withNavratriMode,
  withVratDate,
  type PlanDayKind,
  type PlanDayRef,
} from "@/lib/mealPlan/planDay";
import { generateVratDay } from "@/lib/mealPlan/generateMealPlan";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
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
 * An active meal plan: the day's title with the shopping list and a menu
 * (the week's plan, fasting, travel, the cook's brief, regenerate), the
 * day's totals (tap for the nutrients), chips for any mode that's on, and the
 * shown day's meals to tick off or swap. Prep reminders come from the coach;
 * household and travel setup also live in Profile. Shared by the Diet tab
 * and the meal-plan screen.
 */
export default function DietPlanView({ plan, screenTitle }: Props) {
  const { color } = useColors();
  const router = useRouter();
  const profile = useProfile();
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);
  const [travelOpen, setTravelOpen] = useState(false);
  const [fastingOpen, setFastingOpen] = useState(false);
  const [weekOpen, setWeekOpen] = useState(false);

  // Read once per render: a plan left open past midnight moves on with the next one.
  const today = new Date();
  const todayKey = dayKey(today);
  const todayLog = usePlanDay(todayKey);
  const meals = useAllMeals();
  /** Today's mark; an eaten meal deleted from the log since reads as unmarked. */
  const statusOf = (key: string) => {
    const mark = todayLog[key];
    if (mark?.status !== "eaten" || !mark.mealId) return mark?.status;
    return meals.some((m) => m.id === mark.mealId && m.status !== "deleted") ? "eaten" : undefined;
  };

  // Any day of the week can be shown, to read, cook or swap ahead, picked
  // from the menu's week list; today is the default. A fast shows only itself.
  const todayRef = planDayRefFor(plan, today);
  const fasting = todayRef === "vrat";
  const [shownWeekday, setShownWeekday] = useState<number>();
  const ref: PlanDayRef = fasting ? "vrat" : (shownWeekday ?? today.getDay());
  const isToday = ref === todayRef;
  const { day, targetMacros } = usePlanDayNutrition(plan, today, ref);
  const kind = day.kind;
  const kindLabels: Record<PlanDayKind, string> = {
    main: "Non-veg day",
    veg: "Vegetarian day",
    vrat: "Vrat day",
  };
  const hasVegDays = plan.days.some((d) => d.veg);
  const isWeek = plan.days.length === 7;
  const [makingVrat, setMakingVrat] = useState(false);
  const [vratError, setVratError] = useState<{ message: string; kind: "vrat" | "navratri" } | null>(null);
  const updateVratPlan = async (
    kind: "vrat" | "navratri",
    on: boolean,
    apply: (p: DietPlan, d: Date, v: boolean) => DietPlan
  ) => {
    setVratError(null);
    if (!on || plan.vratDay) {
      saveActiveMealPlan(apply(plan, today, on));
      haptic.selection();
      return;
    }
    // The vrat day is made the first time it's needed, then kept with the plan.
    setMakingVrat(true);
    try {
      const vratDay = await generateVratDay(plan, profile.data);
      saveActiveMealPlan(apply({ ...plan, vratDay }, today, true));
      haptic.success();
    } catch (error) {
      logError(`${kind} generation failed`, error);
      setVratError({ message: "Couldn't make vrat meals. Check your connection and try again.", kind });
    } finally {
      setMakingVrat(false);
    }
  };
  const setFasting = (on: boolean) => updateVratPlan("vrat", on, withVratDate);
  const setNavratri = (on: boolean) => updateVratPlan("navratri", on, withNavratriMode);
  const planTargets = {
    calories: Math.round(macrosToKcal(targetMacros)),
    protein: targetMacros.protein,
    carbs: targetMacros.carbs,
    fat: targetMacros.fat,
  };

  // Under the totals: the veg/non-veg day. The budget is in the plan's
  // settings; it only speaks up here when the plan is over it.
  const subtitle = hasVegDays || fasting ? kindLabels[kind] : "";

  // The budget couldn't buy the targets: the header's "₹1,000 / mo" mustn't read as if it fits.
  const overBudget = plan.budgetAnalysis?.overBudget;
  const overBudgetNote = overBudget
    ? `This plan costs about ${formatCurrency(overBudget.dailyCost * DAYS_PER_MONTH)} a month, more than your ${formatCurrency(overBudget.dailyBudget * DAYS_PER_MONTH)}. It's the cheapest way we found to reach your protein and calories.`
    : undefined;

  // Said out loud when the day can't reach its protein (a vegan day with a soy allergy).
  // A vrat day can't take dal or chana, so it suggests vrat foods instead.
  const proteinShort = proteinGap(day.totalMacros.protein, targetMacros.protein);
  const proteinNote =
    proteinShort !== null
      ? kind === "vrat" ? `This day gives about ${Math.round(day.totalMacros.protein)} g of protein, ${proteinShort} g under your ${Math.round(targetMacros.protein)} g. A little more vrat-friendly protein, like curd, paneer, peanuts or makhana, helps close the gap.` : `This day gives about ${Math.round(day.totalMacros.protein)} g of protein, ${proteinShort} g under your ${Math.round(targetMacros.protein)} g. An extra katori of dal or a handful of roasted chana helps close the gap.`
      : undefined;

  const keys = day.meals.map((meal, index) => planMealKey(meal, index));

  // After every log, today's meals still ahead make up the rest of the day:
  // a heavy lunch or a samosa makes dinner lighter, a skipped breakfast the
  // rest a little bigger. Worked out from the logs, never saved.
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
      : rebalanced.scale < 1 ? "Trimmed remaining meals to fit what you've logged today." : "Adjusted remaining meals to help hit today's targets.";

  const eat = (meal: DietPlanMeal, key: string) => {
    eatPlanMealWithFeedback(key, meal);
  };

  const chooseSwap = (target: SwapTarget, meal: DietPlanMeal) => {
    const oldNames = new Set(target.meal.foods.map((f) => f.name));
    const newNames = new Set(meal.foods.map((f) => f.name));
    const tags = [...(target.meal.flavors ?? []), ...(target.meal.textures ?? [])];
    rememberPlanMealOutcome([...oldNames].filter((n) => !newNames.has(n)), "swappedOut", tags);
    rememberPlanMealOutcome([...newNames].filter((n) => !oldNames.has(n)), "swappedIn");
    // A saved recipe takes the slot it was swapped into.
    saveActiveMealPlan(replacePlanMeal(plan, target.ref, target.index, { ...meal, mealType: target.meal.mealType ?? meal.mealType }));
    setSwapTarget(null);
    haptic.success();
    Toast.show({
      text: `Swapped in ${meal.name}`,
      variant: "success",
    });
  };

  // The ⋯ menu: what changes how the plan runs, not what to eat next.
  const partner = profile.data?.household?.enabled ? profile.data.household.partner : undefined;
  const menu: PopoverOption[] = [
    ...(isWeek && !fasting
      ? [{ Icon: CalendarDaysIcon, text: "This week's plan", onPress: () => { setWeekOpen(true); } }]
      : []),
    { Icon: MoonStarIcon, text: "Fasting (vrat)", onPress: () => { setFastingOpen(true); } },
    { Icon: PlaneIcon, text: "Travel mode", onPress: () => { setTravelOpen(true); } },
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

  // Modes that are on, as chips under the totals.
  const modes: {
    key: string;
    Icon: typeof PlaneIcon;
    label: string;
    a11y: string;
    removable?: boolean;
    onPress: () => void;
  }[] = [
    ...(plan.navratriActive
      ? [{ key: "navratri", Icon: MoonStarIcon, label: "Navratri vrat", a11y: "9-day Navratri Vrat mode", onPress: () => { setFastingOpen(true); } }]
      : fasting
        ? [{
            key: "vrat",
            Icon: MoonStarIcon,
            label: "Fasting today",
            a11y: "End today's fast",
            removable: true,
            onPress: () => { void setFasting(false); },
          }]
        : []),
    // Another day of the week is shown: one tap back to today.
    ...(!isToday && !fasting
      ? [{
          key: "day",
          Icon: CalendarDaysIcon,
          label: WEEKDAY_NAMES[ref === "vrat" ? 0 : ref],
          a11y: "Back to today",
          removable: true,
          onPress: () => { setShownWeekday(undefined); },
        }]
      : []),
    ...(profile.data?.travel?.active
      ? [{ key: "travel", Icon: PlaneIcon, label: "Travel mode", a11y: "Travel mode", onPress: () => { setTravelOpen(true); } }]
      : []),
  ];

  return (
    <>
      {/* The day's meals come first: what to eat next is what this tab is for. */}
      <View style={styles.section}>
        <View style={[styles.sectionHeader, screenTitle ? styles.screenHeader : null]}>
          <View style={styles.titleRow}>
            <Text variant={screenTitle ? "title1" : "title2"} style={styles.flex} numberOfLines={1}>
              {isToday
                ? "Today's meals"
                : `${WEEKDAY_NAMES[ref === "vrat" ? 0 : ref]}'s meals`}
            </Text>
            <View style={styles.actions}>
              <PressableScale
                feedback="light"
                accessibilityRole="button"
                accessibilityLabel="Shopping list"
                onPress={() => {
                  router.push(SHOPPING);
                }}
                style={styles.actionBtn}
              >
                <ShoppingBasketIcon size={22} strokeWidth={1.75} color={color("text")} />
              </PressableScale>
              <Popover
                width={220}
                options={menu}
                trigger={
                  <PressableScale
                    feedback="light"
                    accessibilityRole="button"
                    accessibilityLabel="More options"
                    style={styles.actionBtn}
                  >
                    <EllipsisIcon size={22} strokeWidth={1.75} color={color("text")} />
                  </PressableScale>
                }
              />
            </View>
          </View>
          {/* The planned day's totals on the left, its progress on the right. */}
          <View style={styles.totalsRow}>
            {/* The totals open the day's full nutrients, like Today's summary. */}
            <PressableScale
              feedback="selection"
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel="Nutrition breakdown"
              onPress={() => {
                router.push(NUTRITION);
              }}
              style={styles.totals}
            >
            <Text variant="subhead" tone="textSecondary" numeric numberOfLines={1} style={styles.flexShrink}>
              <Text variant="subhead" weight="600" tone="text" numeric>
                {Math.round(day.totalCalories).toLocaleString()}
              </Text>
              {" kcal, "}
              <Text variant="subhead" weight="600" tone="text" numeric>
                {Math.round(day.totalMacros.protein)}
              </Text>
              {` g protein`}
            </Text>
              <ChevronRightIcon size={16} strokeWidth={2} color={color("textTertiary")} />
            </PressableScale>
          </View>
          {subtitle ? (
            <Text variant="subhead" tone="textSecondary" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
          {/* Only what changes what to eat now. */}
          {[overBudgetNote, proteinNote].map((note) =>
            note ? (
              <Text key={note} variant="subhead" tone="warning">
                {note}
              </Text>
            ) : null
          )}
          {rebalanceNote ? (
            <Text variant="subhead" tone="textSecondary">
              {rebalanceNote}
            </Text>
          ) : null}
          {/* A mode that's on says so here, and comes off in a tap. */}
          {modes.length > 0 ? (
            <View style={styles.chips}>
              {modes.map((m) => (
                <PressableScale
                  key={m.key}
                  feedback="selection"
                  accessibilityRole="button"
                  accessibilityLabel={m.a11y}
                  onPress={m.onPress}
                  style={[styles.chip, { backgroundColor: color("accent", 0.12) }]}
                >
                  <m.Icon size={14} strokeWidth={2.25} color={color("accent")} />
                  <Text variant="subhead" weight="600" tone="accent" numberOfLines={1}>
                    {m.label}
                  </Text>
                  {m.removable ? <XIcon size={14} strokeWidth={2.25} color={color("accent")} /> : null}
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
                  // Swaps are for the meal as planned, not today's resized portions.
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

      {vratError && !fastingOpen ? (
        <ErrorBanner
          message={vratError.message}
          actionLabel="Try again"
          onAction={() => {
            void (vratError.kind === "navratri" ? setNavratri(true) : setFasting(true));
          }}
          onDismiss={() => {
            setVratError(null);
          }}
        />
      ) : null}

      {/* The week's plan: every day, Monday first; picking one shows its meals. */}
      {isWeek ? (
        <ModalSheet
          visible={weekOpen}
          onClose={() => {
            setWeekOpen(false);
          }}
          style={styles.sheet}
        >
          <Text variant="title2">This week’s plan</Text>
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
                  trailing={shown ? <CheckIcon size={20} strokeWidth={2.25} color={color("accent")} /> : undefined}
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

      {/* Fasting is a few days a year: two switches in a sheet, not a screen of them every day. */}
      <ModalSheet
        visible={fastingOpen}
        onClose={() => {
          setFastingOpen(false);
        }}
        style={styles.sheet}
      >
        <Text variant="title2">Fasting (vrat)</Text>
        <ListSection>
          <ListRow
            title="Fasting today (vrat)"
            subtitle={makingVrat ? "Making your vrat meals…" : "Vrat foods only: no grains, pulses, onion or garlic"}
            trailing={
              makingVrat ? (
                <Skeleton style={styles.vratSkeleton} />
              ) : (
                <Switch
                  value={fasting}
                  disabled={makingVrat}
                  onValueChange={(on) => void setFasting(on)}
                  accessibilityLabel="Fasting today (vrat)"
                />
              )
            }
          />
          <ListRow
            title="9-day Navratri Vrat mode"
            subtitle="Serve vrat-safe meals across 9 continuous days, then restore your regular diet automatically."
            trailing={
              makingVrat ? (
                <Skeleton style={styles.vratSkeleton} />
              ) : (
                <Switch
                  value={plan.navratriActive === true}
                  disabled={makingVrat}
                  onValueChange={(on) => void setNavratri(on)}
                  accessibilityLabel="9-day Navratri Vrat mode"
                />
              )
            }
          />
        </ListSection>
        {vratError ? (
          <ErrorBanner
            message={vratError.message}
            actionLabel="Try again"
            onAction={() => {
              void (vratError.kind === "navratri" ? setNavratri(true) : setFasting(true));
            }}
            onDismiss={() => {
              setVratError(null);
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
      <TravelSheet
        visible={travelOpen}
        onClose={() => {
          setTravelOpen(false);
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
    gap: space.xs,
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
  totalsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  totals: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    flexShrink: 1,
    minHeight: 32,
  },
  flexShrink: {
    flexShrink: 1,
  },
  // Bare icons in 48dp targets, the last glyph lined up with the gutter.
  actions: {
    flexDirection: "row",
    flexShrink: 0,
    marginEnd: -space.md,
  },
  actionBtn: {
    width: minTouch,
    height: minTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    marginTop: space.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    minHeight: 32,
    borderRadius: radius.full,
  },
  sheet: {
    gap: space.md,
  },
  vratSkeleton: {
    width: 48,
    height: 28,
    borderRadius: radius.full,
  },
});
