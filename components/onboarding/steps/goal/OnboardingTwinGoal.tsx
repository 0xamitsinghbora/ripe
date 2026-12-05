import { getTwinAsset } from "@/components/body/StylizedDigitalTwin";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import assessBody, { getLookForFat } from "@/lib/body/assessBody";
import { ADULT_AGE, getGoalOptions, getRecommendedGoal, type GoalOption } from "@/lib/body/goals";
import { useTranslation } from "@/lib/i18n";
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";
import type { BodyGoal } from "@/lib/nutrition/bodyGoal";
import { getMinBodyFat, projectBody, UNDERWEIGHT_BMI } from "@/lib/nutrition/bodyProjection";
import { formatPlanTime } from "@/lib/nutrition/planTime";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import kgToLbs from "@/lib/units/kgToLbs";
import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import OnboardingStep from "../../OnboardingStep";

/** Same picture and nearly the same weight: not a choice anyone could make. */
const SAME_WEIGHT_KG = 1;

/** The user taps the body they want. The app works out everything else. */
export default function OnboardingTwinGoal() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const { color } = useColors();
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

  const inputs = buildNutritionInputs({
    ...data,
    sex,
    activityLevel: data.activityLevel ?? "moderately_active",
    goal: data.goal ?? "maintain",
  });
  const allCards = options.map((option) => {
    const plan = projectBody({
      sex,
      height,
      weight,
      body,
      goalBodyFat: option.bodyFat,
      goalExtraMuscle: option.extraMuscle,
      inputs,
    });
    const picture = getTwinAsset(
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
      goal: plan.goal,
      targetWeight: plan.targetWeight,
      targetBodyFat: plan.plan === "maintain" ? undefined : plan.targetBodyFat,
      weightChangeRate: plan.weeklyRateKg,
      goalOption: picked ? option.key : undefined,
      goalBodyFat: option.bodyFat,
      goalExtraMuscle: option.extraMuscle,
      phases: plan.phases.map((p) => ({
        plan: p.plan,
        goal: p.goal,
        targetWeight: p.targetWeight,
        weeklyRateKg: p.weeklyRateKg,
        weeks: p.weeks,
      })),
      targetMuscle: option.muscle,
      bodyGoal: getLookForFat(sex, plan.targetBodyFat) as BodyGoal,
    }));
  };

  // The body shown as chosen is a valid answer, so record it without a touch.
  const recorded = useRef(false);
  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    save(selected, data.goalOption === selected.option.key);
  });

  const formatWeight = (kg: number) =>
    isMetric ? `${Math.round(kg)} kg` : `${Math.round(kgToLbs(kg))} lbs`;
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
        <View style={styles.grid} accessibilityRole="radiogroup">
          {cards.map((card) => {
            const { option, plan, picture } = card;
            const isSelected = card === selected;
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
                <Image source={picture} style={styles.image} resizeMode="cover" />
                {option.key === recommended && (
                  <View style={[styles.badge, { backgroundColor: color("accent") }]}>
                    <Text variant="caption" tone="onAccent">
                      {t("twinGoal.recommended")}
                    </Text>
                  </View>
                )}
                <View style={styles.text}>
                  <Text variant="headline" numeric style={styles.centered}>
                    {formatWeight(plan.targetWeight)}
                  </Text>
                  <Text variant="caption" tone="textSecondary" numeric style={styles.centered}>
                    {plan.plan === "maintain" ? t("twinGoal.today") : (time ?? "")}
                  </Text>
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
    gap: space.md,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: space.md,
  },
  card: {
    width: "48%",
    borderRadius: radius.lg,
    borderWidth: 3,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: 220,
  },
  badge: {
    position: "absolute",
    top: 184,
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
