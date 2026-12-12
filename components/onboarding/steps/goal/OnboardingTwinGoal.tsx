import FilledImage from "@/components/body/FilledImage";
import { getTwinAsset } from "@/components/body/StylizedDigitalTwin";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import assessBody, { getCurrentLook, getLookForFat } from "@/lib/body/assessBody";
import { getAvatar } from "@/lib/body/avatars";
import { ADULT_AGE, getGoalOptions, getRecommendedGoal, type GoalOption } from "@/lib/body/goals";
import { useTranslation } from "@/lib/i18n";
import type { BodyGoal } from "@/lib/nutrition/bodyGoal";
import { getMinBodyFat, PACES, UNDERWEIGHT_BMI, type Pace } from "@/lib/nutrition/bodyProjection";
import { planFields, projectFor } from "@/lib/body/goalPlan";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { formatPlanTime } from "@/lib/nutrition/planTime";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import kgToLbs from "@/lib/units/kgToLbs";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import OnboardingStep from "../../OnboardingStep";
import MedicalDisclaimer from "@/components/ui/MedicalDisclaimer";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

/** Same picture and nearly the same weight: not a choice anyone could make. */
const SAME_WEIGHT_KG = 1;
/**
 * With the effort control above the grid, 190 left row 2 half off a
 * 1080x2400 screen and row 3 plus the disclaimer below the fold (ISS-012).
 */
const IMAGE_HEIGHT = 150;

/** The user taps the body they want. The app works out everything else. */
export default function OnboardingTwinGoal() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const { color } = useColors();
  const advance = useAdvanceAfterPick();
  const isMetric = data.measurementSystem !== "imperial";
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
            undefined,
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
      targetMuscle: option.muscle,
      bodyGoal: getLookForFat(sex, plan.targetBodyFat) as BodyGoal,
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
  const paceLabel = (p: Pace) => t(`twinGoal.effort.${p}`);
  // Underweight: every body on offer is a gain, so "calorie cut" reads wrong (ISS-007).
  const isGainOnly =
    cards.some((c) => c.plan.plan === "gain") &&
    cards.every((c) => c.plan.plan === "gain" || c.plan.plan === "maintain");

  const formatWeight = (kg: number) =>
    isMetric ? `${Math.round(kg)} kg` : `${Math.round(kgToLbs(kg))} lbs`;
  // What changes, so "Slim 64 kg, 2–3 months" next to "Toned 65 kg,
  // 12–19 months" doesn't read as a contradiction.
  const change = (plan: (typeof cards)[number]["plan"]) => {
    const amount = (kg: number) => formatWeight(Math.abs(kg));
    const parts: string[] = [];
    if (plan.fatKg <= -0.5) parts.push(t("twinGoal.loseFat", { amount: amount(plan.fatKg) }));
    if (plan.muscleKg >= 0.5) parts.push(t("twinGoal.buildMuscle", { amount: amount(plan.muscleKg) }));
    if (plan.fatKg >= 0.5) parts.push(t("twinGoal.gainFat", { amount: amount(plan.fatKg) }));
    const text = parts.join(", ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  const label = (option: GoalOption) =>
    option.key === "muscular" && sex === "female"
      ? t("twinGoal.options.muscular.labelFemale")
      : t(`twinGoal.options.${option.key}.label`);

  return (
    <OnboardingStep title={t("twinGoal.title")}>
      <View style={styles.container}>
        {body.age < ADULT_AGE && (
          <Text variant="subhead" tone="textSecondary">
            {t("twinGoal.minorNote")}
          </Text>
        )}
        {/* Effort sets the times on every card, so it comes first. */}
        {body.age >= ADULT_AGE && (
          <View style={styles.effort}>
            <Text variant="subhead" weight="600" style={styles.centered}>
              {t("twinGoal.effort.title")}
            </Text>
            <SegmentedControl
              options={PACES.map(paceLabel)}
              selectedOption={paceLabel(pace)}
              onChange={(label) => {
                setPace(PACES.find((p) => paceLabel(p) === label) ?? "standard");
              }}
            />
            <Text variant="caption" tone="textSecondary" style={styles.centered}>
              {t(isGainOnly ? `twinGoal.effort.${pace}DescGain` : `twinGoal.effort.${pace}Desc`)}
            </Text>
          </View>
        )}
        <View style={styles.grid} accessibilityRole="radiogroup">
          {cards.map((card) => {
            const { option, plan, picture } = card;
            // Outlined only once tapped: tapping moves on, so an outline before
            // that read as "already chosen" and people looked for Next (ISS-014).
            const isSelected = data.goalOption === option.key;
            const time = formatPlanTime(
              t,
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
                accessibilityLabel={label(option)}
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
                      {t("twinGoal.recommended")}
                    </Text>
                  </View>
                )}
                <View style={styles.text}>
                  <Text variant="subhead" weight="600" style={styles.centered}>
                    {label(option)}
                  </Text>
                  <Text variant="caption" tone="textSecondary" style={styles.centered}>
                    {t(`twinGoal.options.${option.key}.summary`)} · ~{Math.round(plan.targetBodyFat)}% BF
                  </Text>
                  <Text variant="headline" numeric style={styles.centered}>
                    {formatWeight(plan.targetWeight)}
                  </Text>
                  <Text variant="caption" tone="textSecondary" numeric style={styles.centered}>
                    {plan.plan === "maintain" ? t("twinGoal.today") : (time ?? "")}
                  </Text>
                  {plan.plan === "maintain" ? null : (
                    <Text variant="caption" tone="textSecondary" numeric style={styles.centered}>
                      {change(plan)}
                    </Text>
                  )}
                  {/* Toned suits this body better: say what Slim leaves out before they pick it (ISS-029). */}
                  {option.key === "slim" && recommended === "toned" ? (
                    <Text variant="caption" tone="warning" style={styles.centered}>
                      {t("twinGoal.slimCaveat")}
                    </Text>
                  ) : null}
                </View>
              </PressableScale>
            );
          })}
        </View>
        <MedicalDisclaimer />
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.sm,
  },
  effort: {
    gap: 2,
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
