import { ChevronRightIcon } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { type ImageSourcePropType, StyleSheet, useWindowDimensions, View } from "react-native";
import FilledImage from "@/components/body/FilledImage";
import Chip from "@/components/ui/Chip";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import assessBody, { getCurrentLook } from "@/shared/body/assessBody";
import { getAvatar, getTwinAsset } from "@/lib/body/avatars";
import { realisticPreviewBodyFat, realisticPreviewMuscle } from "@/lib/body/previewBodyFat";
import { planFields, projectFor } from "@/shared/body/goalPlan";
import { ADULT_AGE, getGoalOptions, getRecommendedGoal, type GoalOption } from "@/lib/body/goals";
import { MATERNITY_GOAL_NOTE } from "@/lib/body/maternityCopy";
import { getMinBodyFat, PACES, UNDERWEIGHT_BMI, type Pace } from "@/shared/nutrition/bodyProjection";
import { plannedWorkouts } from "@/shared/nutrition/buildNutritionInputs";
import { goalBreakdown } from "@/lib/nutrition/goalDisplay";
import { formatPlanTime } from "@/shared/nutrition/planTime";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatWeight } from "@/lib/units/localization";
import { hasLifestyleConditions, maternityOf } from "@/shared/domain";
import { clamp } from "@/shared/math";
import { PACE_LABELS } from "../../activityOptions";
import OnboardingStep from "../../OnboardingStep";

const GOAL_LABELS: Record<GoalOption["key"], string> = {
  stay: "Stay as I am",
  slim: "Slim",
  toned: "Toned",
  muscular: "Muscular",
  ultra_lean: "Very lean",
};

const WORKOUT_PACE_PHRASE = {
  "0-2": "up to 2 workouts a week",
  "3-5": "3 to 5 workouts a week",
  "6+": "6 or more workouts a week",
} as const;

function paceDescription(
  pace: Pace,
  isGainOnly: boolean,
  activityLevel: NonNullable<OnboardingTwinGoalActivity>,
): string {
  const workouts = WORKOUT_PACE_PHRASE[plannedWorkouts({ activityLevel, pace })];
  if (pace === "slow") {
    return isGainOnly
      ? "A small extra in calories. Slower, but easiest to keep up."
      : "A small calorie cut. Slower, but easiest to keep up.";
  }
  if (pace === "standard") {
    return isGainOnly
      ? `A moderate extra in calories and ${workouts}.`
      : `A moderate calorie cut and ${workouts}.`;
  }
  return isGainOnly
    ? `The most that still builds lean muscle, and ${workouts}.`
    : `The biggest safe calorie cut, and ${workouts}.`;
}

type OnboardingTwinGoalActivity = Parameters<typeof plannedWorkouts>[0]["activityLevel"];

/** Same picture and nearly the same weight: not a choice anyone could make. */
const SAME_WEIGHT_KG = 1;

type GoalCard = {
  option: GoalOption;
  plan: ReturnType<typeof projectFor>;
  picture: ImageSourcePropType;
};

/** You today beside you at the goal. The user picks the body; the app works out the rest. */
export default function OnboardingTwinGoal() {
  const { data, setData } = useOnboardingContext();
  const { color } = useColors();
  const { height: screenHeight } = useWindowDimensions();
  const sex = data.sex ?? "male";
  const { weight, height } = data;
  const body = assessBody(data);
  const bmi = weight / (height * height);
  const options = getGoalOptions({
    sex,
    bmi,
    body,
    minBodyFat: getMinBodyFat(sex, weight, height, body.bodyFat),
    maternity: maternityOf(data),
  });

  const activityLevel = data.activityLevel ?? "moderately_active";
  // "Today" shows the body they picked on the previous screen, drawn the same
  // way. The numbers still blend it with height, weight and waist, which can
  // land a band softer, but a different picture read as "we don't believe you".
  const pickedLook = getCurrentLook(data);
  const today = pickedLook
    ? getAvatar(sex, pickedLook, "never").source
    : getTwinAsset(sex, body.bodyFat, body.muscle, bmi);
  const isLifestyleManaged = hasLifestyleConditions(data);
  const availablePaces: readonly Pace[] = isLifestyleManaged ? ["slow", "standard"] : PACES;
  const [rawPace, setPace] = useState<Pace>(data.pace ?? "standard");
  const pace: Pace = availablePaces.includes(rawPace) ? rawPace : "standard";
  const person = { ...data, sex, activityLevel, goal: data.goal ?? "maintain" };
  const allCards: GoalCard[] = options.map((option) => {
    const plan = projectFor(person, option, activityLevel, pace);
    const targetBmi = plan.targetWeight / (height * height);
    const picture =
      plan.plan === "maintain"
        ? today
        : getTwinAsset(
            sex,
            realisticPreviewBodyFat(sex, plan.targetBodyFat, targetBmi),
            realisticPreviewMuscle(sex, option.muscle, targetBmi),
            targetBmi,
          );
    return { option, plan, picture };
  });
  const cards = allCards.filter(
    (card, i) =>
      !allCards
        .slice(0, i)
        .some(
          (c) =>
            c.picture === card.picture &&
            Math.abs(c.plan.targetWeight - card.plan.targetWeight) < SAME_WEIGHT_KG,
        ),
  );

  const recommended = getRecommendedGoal({
    sex,
    body,
    isUnderweight: bmi < UNDERWEIGHT_BMI,
    options: cards.map((c) => c.option),
  });
  const [pickedKey, setPickedKey] = useState(data.goalOption ?? recommended);
  const selected = cards.find((c) => c.option.key === pickedKey) ?? cards[0];
  const { plan } = selected;

  /** `picked` is off when nobody tapped, so a later recommendation can differ. */
  const save = (card: GoalCard, picked: boolean) => {
    setData((prev) => ({
      ...prev,
      ...planFields(card.plan),
      goalOption: picked ? card.option.key : undefined,
      pace,
      goalBodyFat: card.option.bodyFat,
      goalExtraMuscle: card.option.extraMuscle,
    }));
  };

  // The body shown as chosen is a valid answer, so record it without a touch.
  // Again when the effort changes, so the saved plan matches the times shown.
  const recorded = useRef<Pace | undefined>(undefined);
  useEffect(() => {
    if (recorded.current === pace) return;
    recorded.current = pace;
    save(selected, data.goalOption === selected.option.key);
  });

  // Underweight: every body on offer is a gain, so "calorie cut" reads wrong.
  const isGainOnly =
    cards.some((c) => c.plan.plan === "gain") &&
    cards.every((c) => c.plan.plan === "gain" || c.plan.plan === "maintain");

  const unitLabel = data.measurementSystem === "imperial" ? "lbs" : "kg";
  const amount = (n: number) => `${Math.abs(n)} ${unitLabel}`;
  const change = (() => {
    if (plan.plan === "maintain") return "Keep your weight and your strength";
    const { muscle, fat } = goalBreakdown({
      startKg: weight,
      targetWeightKg: plan.targetWeight,
      muscleKg: plan.muscleKg,
      fatKg: plan.fatKg,
      system: data.measurementSystem,
    });
    const parts: string[] = [];
    if (fat < 0) parts.push(`lose ${amount(fat)} fat`);
    if (muscle > 0) parts.push(`build ${amount(muscle)} muscle`);
    if (fat > 0) parts.push(`gain ${amount(fat)} fat`);
    if (parts.length === 0) {
      return plan.muscleKg > 0 && plan.fatKg < 0
        ? "Less fat, more muscle"
        : "Keep your weight and your strength";
    }
    const text = parts.join(", ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  })();
  const time = formatPlanTime(plan.weeks, (body.high - body.low) / 2, data.weighedAt !== undefined);
  const label = (option: GoalOption) =>
    option.key === "muscular" && sex === "female" ? "Strong" : GOAL_LABELS[option.key];
  const isCompact = screenHeight < 720;
  const figure = {
    height: isCompact
      ? Math.round(clamp(screenHeight * 0.21, 125, 160))
      : Math.round(clamp(screenHeight * 0.28, 170, 250)),
  };

  return (
    <OnboardingStep title="Where do you want to get to?">
      <View style={[styles.container, isCompact && styles.compactContainer]}>
        {maternityOf(data) ? (
          <Text variant="subhead" tone="textSecondary">
            {MATERNITY_GOAL_NOTE}
          </Text>
        ) : null}
        {body.age < ADULT_AGE && (
          <Text variant="subhead" tone="textSecondary">
            You&apos;re still growing, so we don&apos;t set weight-loss goals. If you&apos;re worried about your weight,
            talk to a doctor.
          </Text>
        )}
        <Surface style={styles.figures}>
          <View style={styles.side}>
            <FilledImage source={today} style={[styles.picture, figure, styles.today]} />
            <Text variant="caption" tone="textSecondary">
              Today
            </Text>
            <Text weight="700" numeric>
              {formatWeight(weight, data.measurementSystem)}
            </Text>
          </View>
          <ChevronRightIcon size={28} color={color("textTertiary")} />
          <View style={styles.side}>
            <FilledImage source={selected.picture} style={[styles.picture, figure]} />
            <Text variant="caption" tone="textSecondary">
              Goal
            </Text>
            <Text weight="700" numeric>
              {formatWeight(plan.targetWeight, data.measurementSystem)}
            </Text>
          </View>
        </Surface>
        {plan.plan !== "maintain" ? (
          <Text variant="caption" tone="textTertiary" style={styles.centered}>
            Illustrations are a general guide, not an exact outcome.
          </Text>
        ) : null}
        <View style={styles.options} accessibilityRole="radiogroup">
          {cards.map((card) => (
            <Chip
              key={card.option.key}
              label={label(card.option)}
              accessibilityRole="radio"
              accessibilityLabel={
                card.option.key === recommended ? `${label(card.option)}, Recommended` : label(card.option)
              }
              selected={card.option.key === selected.option.key}
              onPress={() => {
                setPickedKey(card.option.key);
                save(card, true);
              }}
            />
          ))}
        </View>
        <View style={styles.summary} accessibilityLiveRegion="polite">
          <Text variant="subhead" weight="700" style={styles.centered} numeric>
            {change}
          </Text>
          <Text variant="caption" tone="textSecondary" style={styles.centered} numeric>
            {[selected.option.key === recommended ? "Recommended for you" : undefined, plan.plan === "maintain" ? undefined : time]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
        {body.age >= ADULT_AGE && plan.plan !== "maintain" && (
          <View style={styles.pace}>
            <Text variant="caption" weight="700">
              Pace
            </Text>
            <SegmentedControl
              size="md"
              options={availablePaces.map((p) => PACE_LABELS[p])}
              selectedOption={PACE_LABELS[pace]}
              onChange={(picked) => {
                setPace(availablePaces.find((p) => PACE_LABELS[p] === picked) ?? "standard");
              }}
            />
            <Text variant="caption" tone="textSecondary" style={styles.centered}>
              {paceDescription(pace, isGainOnly, activityLevel)}
              {isLifestyleManaged ? " Steady pace keeps hormones and energy supported." : ""}
            </Text>
          </View>
        )}
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.lg },
  compactContainer: { gap: space.sm },
  figures: { flexDirection: "row", alignItems: "center", gap: space.sm },
  side: { flex: 1, alignItems: "center", gap: 2 },
  picture: { width: "100%" },
  today: { opacity: 0.5 },
  options: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm },
  summary: { gap: 2 },
  centered: { textAlign: "center" },
  pace: { gap: space.sm },
});
