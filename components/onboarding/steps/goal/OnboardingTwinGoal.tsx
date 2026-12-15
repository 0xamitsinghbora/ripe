import FilledImage from "@/components/body/FilledImage";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import assessBody, { getCurrentLook } from "@/lib/body/assessBody";
import { getAvatar, getTwinAsset } from "@/lib/body/avatars";
import { ADULT_AGE, getGoalOptions, getRecommendedGoal, type GoalOption } from "@/lib/body/goals";
import { getMinBodyFat, PACES, UNDERWEIGHT_BMI, type Pace } from "@/lib/nutrition/bodyProjection";
import { planFields, projectFor } from "@/lib/body/goalPlan";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { formatPlanTime } from "@/lib/nutrition/planTime";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatWeight } from "@/lib/units/localization";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { PACE_LABELS } from "../../activityOptions";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

const GOAL_OPTION_LABELS: Record<GoalOption["key"], string> = {
  stay: "Stay",
  slim: "Slim",
  toned: "Toned",
  muscular: "Muscular",
  ultra_lean: "Ultra lean",
};

const GOAL_OPTION_SUBTITLES: Record<GoalOption["key"], string> = {
  stay: "Maintain current shape",
  slim: "Lighter weight, less fat",
  toned: "Lean waist, light muscle",
  muscular: "Athletic muscle & strength",
  ultra_lean: "Lowest fat, visible abs",
};

const GAIN_PACE_COPY: Record<Pace, string> = {
  slow: "A small calorie surplus and light strength workouts. Slower, but easiest to keep up.",
  standard: "A moderate calorie surplus and 3–5 strength workouts a week. The best balance.",
  fast: "The biggest surplus that still builds lean muscle, 6+ workouts a week and protein every day. Hardest, and quickest.",
};

const STANDARD_PACE_COPY: Record<Pace, string> = {
  slow: "A small calorie cut. Losing fat needs no workouts; building muscle takes 2–3 short ones a week. Slower, but easiest to keep up.",
  standard: "A moderate calorie cut and 3–5 workouts a week. The best balance.",
  fast: "The biggest safe calorie cut, 6+ workouts a week and protein every day. Hardest, and quickest.",
};

/** Same picture and nearly the same weight: not a choice anyone could make. */
const SAME_WEIGHT_KG = 1;
/**
 * With the effort control above the grid, 190 left row 2 half off a
 * 1080x2400 screen and row 3 below the fold.
 */
const IMAGE_HEIGHT = 150;

/** The user taps the body they want. The app works out everything else. */
export default function OnboardingTwinGoal() {
  const { data, setData } = useOnboardingContext();
  const { color } = useColors();
  const advance = useAdvanceAfterPick();
  const sex = data.sex ?? "male";
  const { weight, height } = data;
  const body = assessBody(data);
  const bmi = weight / (height * height);
  const options = getGoalOptions({
    sex,
    bmi,
    body,
    minBodyFat: getMinBodyFat(sex, weight, height, body.bodyFat),
  });

  const activityLevel = data.activityLevel ?? "moderately_active";
  // "Today" shows the body they picked on the previous screen, drawn the same
  // way. The numbers still blend it with height, weight and waist, which can
  // land a band softer, but a different picture read as "we don't believe you".
  const pickedLook = getCurrentLook(data);
  const pickedLookMuscle = assessBody({ ...data, look: undefined }).muscle;
  const [pace, setPace] = useState<Pace>(data.pace ?? "standard");
  const person = { ...data, sex, activityLevel, goal: data.goal ?? "maintain" };
  const allCards = options.map((option) => {
    const plan = projectFor(person, option, activityLevel, pace);
    const picture =
      plan.plan === "maintain" && pickedLook
        ? getAvatar(sex, pickedLook, pickedLookMuscle).source
        : getTwinAsset(
            sex,
            plan.targetBodyFat,
            option.muscle,
            plan.targetWeight / (height * height),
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

  /** `picked` is off when nobody tapped, so a later recommendation can differ. */
  const save = ({ option, plan }: (typeof cards)[number], picked: boolean) => {
    setData((prev) => ({
      ...prev,
      ...planFields(plan),
      goalOption: picked ? option.key : undefined,
      pace,
      goalBodyFat: option.bodyFat,
      goalExtraMuscle: option.extraMuscle,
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
  const paceLabel = (p: Pace) => PACE_LABELS[p];
  // Underweight: every body on offer is a gain, so "calorie cut" reads wrong.
  const isGainOnly =
    cards.some((c) => c.plan.plan === "gain") &&
    cards.every((c) => c.plan.plan === "gain" || c.plan.plan === "maintain");

  const amount = (kg: number) => formatWeight(Math.abs(kg), data.measurementSystem);
  // What changes, so "Slim 64 kg, 2–3 months" next to "Toned 65 kg,
  // 12–19 months" doesn't read as a contradiction.
  const change = (plan: (typeof cards)[number]["plan"]) => {
    const parts: string[] = [];
    if (plan.fatKg <= -0.5) parts.push(`lose ${amount(plan.fatKg)} fat`);
    if (plan.muscleKg >= 0.5) parts.push(`build ${amount(plan.muscleKg)} muscle`);
    if (plan.fatKg >= 0.5) parts.push(`gain ${amount(plan.fatKg)} fat`);
    const text = parts.join(", ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  const label = (option: GoalOption) =>
    option.key === "muscular" && sex === "female"
      ? "Strong"
      : GOAL_OPTION_LABELS[option.key];

  return (
    <OnboardingStep title="Which body do you want?">
      <View style={styles.container}>
        {body.age < ADULT_AGE && (
          <Text variant="subhead" tone="textSecondary">
            You’re still growing, so we don’t set weight-loss goals. If you’re worried about your weight, talk to a doctor.
          </Text>
        )}
        {/* Effort sets the times on every card, so it comes first. */}
        {body.age >= ADULT_AGE && (
          <View style={styles.effort}>
            <Text variant="subhead" weight="600" style={styles.centered}>
              How hard do you want to push?
            </Text>
            <SegmentedControl
              options={PACES.map(paceLabel)}
              selectedOption={paceLabel(pace)}
              onChange={(label) => {
                setPace(PACES.find((p) => paceLabel(p) === label) ?? "standard");
              }}
            />
            <Text variant="subhead" tone="textSecondary" style={styles.centered}>
              {(isGainOnly ? GAIN_PACE_COPY : STANDARD_PACE_COPY)[pace]}
            </Text>
          </View>
        )}
        <View style={styles.grid} accessibilityRole="radiogroup">
          {cards.map((card) => {
            const { option, plan, picture } = card;
            // Outlined only once tapped: tapping moves on, so an outline before
            // that read as "already chosen" and people looked for Next.
            const isSelected = data.goalOption === option.key;
            const time = formatPlanTime(
              plan.weeks,
              (body.high - body.low) / 2,
              data.weighedAt !== undefined,
            );
            return (
              <PressableScale
                key={option.key}
                feedback="selection"
                onPress={() => {
                  setPickedKey(option.key);
                  save(card, true);
                  advance();
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={option.key === recommended ? `${label(option)}, Recommended` : label(option)}
                style={[
                  styles.card,
                  {
                    backgroundColor: color("fill"),
                    borderColor: isSelected ? color("accent") : color("fill"),
                  },
                ]}
              >
                <FilledImage source={picture} style={styles.image} />
                {option.key === recommended && (
                  <View style={[styles.badge, { backgroundColor: color("accent") }]}>
                    <Text variant="caption" tone="onAccent">
                      Recommended
                    </Text>
                  </View>
                )}
                <View style={styles.text}>
                  <Text variant="subhead" weight="600" style={styles.centered}>
                    {label(option)}
                  </Text>
                  <Text variant="caption" tone="textSecondary" style={styles.centered}>
                    {GOAL_OPTION_SUBTITLES[option.key]} · ~{Math.round(plan.targetBodyFat)}% BF
                  </Text>
                  <Text variant="headline" numeric style={styles.centered}>
                    {formatWeight(plan.targetWeight, data.measurementSystem)}
                  </Text>
                  <Text variant="caption" tone="textSecondary" numeric style={styles.centered}>
                    {plan.plan === "maintain" ? "Today" : (time ?? "")}
                  </Text>
                  {plan.plan === "maintain" ? null : (
                    <Text variant="caption" tone="textSecondary" numeric style={styles.centered}>
                      {change(plan)}
                    </Text>
                  )}
                  {/* Toned suits this body better: say what Slim leaves out before they pick it. */}
                  {option.key === "slim" && recommended === "toned" ? (
                    <Text variant="caption" tone="warning" style={styles.centered}>
                      Smaller, but no firmer: no muscle built
                    </Text>
                  ) : null}
                </View>
              </PressableScale>
            );
          })}
        </View>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.sm,
  },
  effort: {
    gap: space.sm,
  },
  // An odd last card sits in the middle, as on the look step.
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: space.md,
    rowGap: space.md,
  },
  card: {
    width: "47%",
    borderRadius: radius.lg,
    borderWidth: 3,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: IMAGE_HEIGHT,
  },
  badge: {
    position: "absolute",
    top: IMAGE_HEIGHT - 32,
    alignSelf: "center",
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  text: {
    padding: space.sm,
  },
  centered: {
    textAlign: "center",
  },
});
