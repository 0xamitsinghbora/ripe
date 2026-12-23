import { format, isSameDay, startOfDay } from "date-fns";
import { useRouter } from "expo-router";
import { ChartColumnIcon, EllipsisIcon, MoonStarIcon, RefreshCwIcon, UsersIcon, XIcon } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { eatPlanMealWithFeedback } from "@/components/mealPlan/eatPlanMeal";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ListSection from "@/components/ui/ListSection";
import Popover, { type PopoverOption } from "@/components/ui/Popover";
import RoundButton from "@/components/ui/RoundButton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { useAllMeals, usePlanDay, useProfile } from "@/lib/db/hooks";
import { clearPlanMeal } from "@/lib/db/repositories/planLogRepository";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { mealsLoggedOnDay, reconcilePlanDay, todayPortions } from "@/lib/mealPlan/dayPortions";
import { planDayBreakdown, weekDates } from "@/lib/mealPlan/foodTab";
import { dayKey, dietOfDay, planDayRefFor, planMealCoverage, planMealKey, type PlanMealCoverageEntry } from "@/lib/mealPlan/planDay";
import { planTargetGapNote, proteinGapNote } from "@/lib/mealPlan/proteinGap";
import useFastingMode from "@/lib/mealPlan/useFastingMode";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
import { disableTravelMode } from "@/lib/travel/travelMode";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatCurrency } from "@/lib/units/localization";
import { DAYS_PER_MONTH, formatInteger } from "@/shared/math";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import type { DietPlan } from "@/shared/plans";
import { buildHouseholdCookBrief, formatHouseholdCookText } from "@/shared/plans/household";
import { kitchenRestricts } from "@/shared/plans/kitchen";
import DietFastingSheet, { FastingError } from "./DietFastingSheet";
import DietMealRow from "./DietMealRow";
import DietShortcuts from "./DietShortcuts";
import DietWeekStrip from "./DietWeekStrip";
import MealSwapSheet, { type SwapTarget } from "./MealSwapSheet";

type Props = {
  plan: DietPlan;
  /** On the Food tab the title is the screen's; elsewhere the header has it. */
  screenTitle?: boolean;
  /** Shown under the title, over the plan (a festival week). */
  notice?: React.ReactNode;
};

/** FD-07: one day of the plan, with a swap on every meal and shopping and prep one tap away. */
export default function DietPlanView({ plan, screenTitle, notice }: Props) {
  const { color } = useColors();
  const router = useRouter();
  const profile = useProfile();
  const meals = useAllMeals();
  const fasting = useFastingMode(plan);
  const [isFastingOpen, setIsFastingOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);
  const today = new Date();
  const [picked, setPicked] = useState<Date>();
  const shown = picked ?? today;
  const isToday = isSameDay(shown, today);

  const { day, targetMacros, dayTargetChange } = usePlanDayNutrition(plan, shown, planDayRefFor(plan, shown));
  const log = usePlanDay(dayKey(shown));
  const dayKeyMs = startOfDay(shown).getTime();
  const loggedToday = useMemo(
    () => (isToday ? mealsLoggedOnDay(meals, new Date(dayKeyMs)) : []),
    [isToday, meals, dayKeyMs],
  );
  const coverage = useMemo(
    () =>
      isToday
        ? planMealCoverage(day.meals, log, loggedToday)
        : new Map<string, PlanMealCoverageEntry<(typeof meals)[number]>>(),
    [isToday, day.meals, log, loggedToday],
  );

  const keys = useMemo(() => day.meals.map((meal, index) => planMealKey(meal, index)), [day.meals]);
  const targetKcal = Math.round(macrosToKcal(targetMacros));
  const rebalanced = useMemo(
    () =>
      isToday
        ? todayPortions({ meals: day.meals, log, logged: meals, targets: targetMacros, today: new Date(dayKeyMs) })
        : { meals: day.meals, scale: 1 },
    [isToday, day.meals, log, meals, targetMacros, dayKeyMs],
  );
  const summary = useMemo(
    () => reconcilePlanDay({ isToday, meals: rebalanced.meals, coverage, loggedToday, targetKcal }),
    [isToday, rebalanced.meals, coverage, loggedToday, targetKcal],
  );
  const hasSkipped = [...coverage.values()].some((entry) => entry.status === "skipped");
  const startMs = profile.data?.phaseStartedAt ?? plan.createdAt;
  const isBeforeStart = startMs !== undefined && startOfDay(shown).getTime() < startOfDay(startMs).getTime();
  const breakdown = planDayBreakdown({ ...summary, hasSkipped, isBeforeStart });

  const travel = profile.data?.travel?.active === true ? profile.data.travel : undefined;
  const overBudget = plan.budgetAnalysis?.overBudget;
  const bankedRoom =
    !isToday && dayTargetChange > 0 && summary.totalKcal < targetKcal - 50
      ? Math.round(targetKcal - summary.totalKcal)
      : 0;
  const notes = [
    rebalanced.scale < 1
      ? "The meals left are smaller, to fit what you've logged today."
      : rebalanced.scale > 1
        ? "The meals left are bigger, to reach today's target."
        : undefined,
    bankedRoom > 0
      ? `You banked +${formatInteger(Math.round(dayTargetChange))} kcal for this day, leaving ${formatInteger(bankedRoom)} kcal for a festive treat or bigger servings.`
      : undefined,
    overBudget
      ? `This plan costs about ${formatCurrency(overBudget.dailyCost * DAYS_PER_MONTH)} a month, more than your ${formatCurrency(overBudget.dailyBudget * DAYS_PER_MONTH)}. It's the cheapest way we found to reach your protein and calories.`
      : undefined,
    bankedRoom === 0
      ? planTargetGapNote({
          totalKcal: summary.totalKcal,
          targetKcal,
          carbs: loggedToday.length === 0 ? day.totalMacros.carbs : undefined,
          targetCarbs: loggedToday.length === 0 ? targetMacros.carbs : undefined,
          rebalanced: isToday && rebalanced.scale !== 1,
        })
      : undefined,
    proteinGapNote({
      have: summary.proteinG,
      target: targetMacros.protein,
      mealCount: day.meals.length,
      diet: dietOfDay(plan, day.kind),
      isFasting: day.kind === "fasting",
      noKitchen: (travel !== undefined && travel.foodSetup !== "kitchen") || kitchenRestricts(profile.data?.kitchenAppliances),
    }),
  ].filter((note) => note !== undefined && note !== "");

  const dayName = isToday ? "Today" : format(shown, "EEEE");
  const dayKind =
    day.kind === "fasting" ? "Fasting day" : day.kind === "veg" && plan.days.some((d) => !d.veg) ? "Vegetarian day" : undefined;

  const partner = profile.data?.household?.enabled ? profile.data.household.partner : undefined;
  const menu: PopoverOption[] = [
    {
      Icon: MoonStarIcon,
      text: "Fasting",
      onPress: () => {
        setIsFastingOpen(true);
      },
    },
    ...(partner
      ? [
          {
            Icon: UsersIcon,
            text: "Share with the cook",
            onPress: () => {
              const brief = buildHouseholdCookBrief(rebalanced.meals, plan.dietaryPreference, plan.allergies, targetKcal, partner);
              void Share.share({ message: formatHouseholdCookText(brief) });
            },
          },
        ]
      : []),
    {
      Icon: RefreshCwIcon,
      text: "Make a new plan",
      onPress: () => {
        router.push("/app/(mealPlan)/generate");
      },
    },
  ];

  return (
    <View style={styles.stack}>
      <View style={styles.top}>
        {screenTitle ? (
          <Title size="screen" style={styles.grow}>
            Food
          </Title>
        ) : (
          <View style={styles.grow} />
        )}
        <RoundButton
          icon={ChartColumnIcon}
          label="Plan nutrition"
          onPress={() => {
            router.push("/app/(mealPlan)/nutrition");
          }}
        />
        <Popover width={220} options={menu} trigger={<RoundButton icon={EllipsisIcon} label="More options" />} />
      </View>

      {notice}

      {travel ? (
        <Surface tint="water" padding="lg" style={styles.travel}>
          <Text variant="subhead" weight="600" style={styles.grow}>
            Travel mode is on, with simpler meals
          </Text>
          <Button variant="text" size="sm" onPress={disableTravelMode}>
            Turn off
          </Button>
        </Surface>
      ) : null}

      <DietWeekStrip
        days={weekDates(today, getFirstDayOfWeek())}
        today={today}
        selected={shown}
        onSelect={(next) => {
          setPicked(isSameDay(next, today) ? undefined : next);
        }}
      />

      <View style={styles.heading}>
        <View style={styles.headingRow}>
          <Text variant="title2" weight="800" accessibilityRole="header" style={styles.grow} numeric>
            {`${dayName} · ${formatInteger(summary.totalKcal)} kcal`}
          </Text>
          <Text variant="caption" tone="textSecondary" numeric>
            {`Protein ${summary.proteinG} g`}
          </Text>
        </View>
        <Text variant="caption" tone="textSecondary" numeric>
          {breakdown}
        </Text>
      </View>
      {dayKind ? (
        <View style={styles.chips}>
          <Chip
            compact
            label={fasting.isFasting && isToday && !fasting.isNavratri ? "Fasting today" : dayKind}
            accessibilityRole="button"
            icon={fasting.isFasting && isToday && !fasting.isNavratri ? <XIcon size={14} color={color("text")} /> : undefined}
            accessibilityLabel={day.kind === "fasting" ? "Fasting. Change" : dayKind}
            onPress={() => {
              if (fasting.isFasting && isToday && !fasting.isNavratri) void fasting.set("fasting", false);
              else setIsFastingOpen(true);
            }}
          />
        </View>
      ) : null}

      <ListSection>
        {rebalanced.meals.map((meal, index) => {
          const key = keys[index];
          const entry = coverage.get(key);
          const isSelfLogged = entry?.status === "eaten" && entry.source === "logged";
          const loggedMeal = isSelfLogged ? entry.meal : undefined;
          const rowStatus = entry?.status === "skipped" ? "skipped" : isSelfLogged ? "logged" : entry?.status;
          return (
            <DietMealRow
              key={key}
              meal={meal}
              index={index}
              status={rowStatus}
              loggedOverride={
                loggedMeal ? { name: loggedMeal.name, calories: Math.round(loggedMeal.totalMacros?.calories ?? 0) } : undefined
              }
              onEat={
                isToday
                  ? () => {
                      eatPlanMealWithFeedback(key, meal);
                    }
                  : undefined
              }
              onUndo={
                isToday && !isSelfLogged
                  ? () => {
                      clearPlanMeal(key);
                      haptic.selection();
                    }
                  : undefined
              }
              onRecipe={() => {
                if (loggedMeal) {
                  router.push({ pathname: "/app/(meal)/meal", params: { mealId: loggedMeal.id } });
                  return;
                }
                router.push({ pathname: "/app/(mealPlan)/recipe", params: { day: String(day.ref), index: String(index) } });
              }}
              onSwap={() => {
                setSwapTarget({
                  meal: day.meals[index],
                  displayMeal: meal,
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

      {notes.map((note) => (
        <Surface key={note} padding="lg">
          <Text variant="subhead" weight="500" tone="textSecondary">
            {note}
          </Text>
        </Surface>
      ))}
      {isFastingOpen ? null : <FastingError fasting={fasting} />}

      <DietShortcuts plan={plan} />

      <DietFastingSheet
        visible={isFastingOpen}
        fasting={fasting}
        onClose={() => {
          setIsFastingOpen(false);
        }}
      />
      <MealSwapSheet
        plan={plan}
        target={swapTarget}
        onClose={() => {
          setSwapTarget(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  top: { flexDirection: "row", alignItems: "center", gap: space.sm },
  grow: { flex: 1, minWidth: 0 },
  travel: { flexDirection: "row", alignItems: "center", gap: space.sm },
  heading: { gap: 2, paddingHorizontal: space.xs, marginTop: space.xs },
  headingRow: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  chips: { flexDirection: "row" },
});
