import FilledImage from "@/components/body/FilledImage";
import { PeekCarousel } from "@/components/ui/Carousel";
import PressableScale from "@/components/ui/PressableScale";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { useOnboardingContext } from "@/context/OnboardingContext";
import assessBody, { getCurrentLook } from "@/lib/body/assessBody";
import { getAvatar, getTwinAsset } from "@/lib/body/avatars";
import { planFields, projectFor } from "@/lib/body/goalPlan";
import { ADULT_AGE, getGoalOptions, getRecommendedGoal, type GoalOption } from "@/lib/body/goals";
import { getMinBodyFat, PACES, UNDERWEIGHT_BMI, type Pace } from "@/lib/nutrition/bodyProjection";
import { formatPlanTime } from "@/lib/nutrition/planTime";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, radius, shadows, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatWeight } from "@/lib/units/localization";
import { clamp } from "@/shared/math";
import { useEffect, useRef, useState } from "react";
import { type ImageSourcePropType, StyleSheet, useWindowDimensions, View } from "react-native";
import { PACE_LABELS } from "../../activityOptions";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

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
const DOT_SPACE = 8 + space.sm;

type GoalCardItem = {
  option: GoalOption;
  plan: ReturnType<typeof projectFor>;
  picture: ImageSourcePropType;
};

/** The user taps the body they want. The app works out everything else. */
export default function OnboardingTwinGoal() {
  const { data, setData } = useOnboardingContext();
  const { color, scheme } = useColors();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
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
  const allCards: GoalCardItem[] = options.map((option) => {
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
  const save = ({ option, plan }: GoalCardItem, picked: boolean) => {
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
  const change = (plan: GoalCardItem["plan"]) => {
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

  const [carouselHeight, setCarouselHeight] = useState(0);
  const cardWidth = Math.round(clamp(screenWidth - 64, 280, 352));
  const dotsSpace = cards.length > 1 ? DOT_SPACE : 0;
  const maxCardHeight =
    carouselHeight > 0 ? Math.max(192, carouselHeight - dotsSpace - 10) : Number.POSITIVE_INFINITY;
  const cardHeight = Math.min(Math.round(clamp(screenHeight * 0.36, 212, 276)), maxCardHeight);
  const imageWidth = Math.round(cardWidth * 0.4);
  const initialIndex = Math.max(
    0,
    cards.findIndex((c) => c.option.key === pickedKey),
  );

  return (
    <OnboardingStep
      eyebrow="Target physique"
      eyebrowTone="workout"
      title="Which body do you want?"
      fill
    >
      <View style={styles.container}>
        {body.age < ADULT_AGE && (
          <Text variant="subhead" tone="textSecondary">
            You’re still growing, so we don’t set weight-loss goals. If you’re worried about your weight, talk to a doctor.
          </Text>
        )}

        <View
          style={styles.carouselArea}
          onLayout={(e) => {
            const next = Math.floor(e.nativeEvent.layout.height);
            if (next > 0 && next !== carouselHeight) setCarouselHeight(next);
          }}
        >
          <PeekCarousel
            items={cards}
            keyExtractor={(card) => card.option.key}
            itemWidth={cardWidth}
            initialIndex={initialIndex}
            dotLabel={(card) => label(card.option)}
            accessibilityRole="radiogroup"
            renderItem={({ item: card, isActive, scrollToItem }) => {
              const { option, plan, picture } = card;
              // Outlined only once tapped: tapping moves on, so an outline before
              // that read as "already chosen" and people looked for Next.
              const isSelected = data.goalOption === option.key;
              const isRecommended = option.key === recommended;
              const title = label(option);
              const time = formatPlanTime(
                plan.weeks,
                (body.high - body.low) / 2,
                data.weighedAt !== undefined,
              );
              const delta = plan.plan === "maintain" ? undefined : change(plan);
              const statusText = plan.plan === "maintain" ? "Today" : (time ?? "");

              return (
                <PressableScale
                  feedback={isActive ? "selection" : "none"}
                  onPress={() => {
                    if (!isActive) {
                      haptic.selection();
                      scrollToItem();
                      return;
                    }
                    setPickedKey(option.key);
                    save(card, true);
                    advance();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={isRecommended ? `${title}, Recommended` : title}
                    style={[
                      styles.card,
                      {
                        minHeight: cardHeight,
                        backgroundColor: color("surface"),
                        boxShadow: scheme === "dark" ? undefined : shadows.card,
                        borderColor: scheme === "dark" ? color("border", 0.65) : undefined,
                        borderWidth: scheme === "dark" ? StyleSheet.hairlineWidth : 0,
                      },
                    ]}
                  >
                  <FilledImage source={picture} style={[styles.image, { width: imageWidth }]} />
                  <View style={styles.cardBody}>
                    <View style={styles.topGroup}>
                      {isRecommended && (
                        <View style={[styles.badge, continuousCurve, { backgroundColor: color("accent") }]}>
                          <Text variant="caption" weight="600" tone="onAccent">
                            Recommended
                          </Text>
                        </View>
                      )}
                      <Title variant="title2" serif>
                        {title}
                      </Title>
                      <Text variant="caption" tone="textSecondary">
                        {GOAL_OPTION_SUBTITLES[option.key]}
                      </Text>
                    </View>

                    <View style={styles.metricsGroup}>
                      <View style={styles.weightRow}>
                        <Text variant="title2" weight="700" numeric>
                          {formatWeight(plan.targetWeight, data.measurementSystem)}
                        </Text>
                        <Text variant="caption" tone="textSecondary" numeric>
                          ~{Math.round(plan.targetBodyFat)}% BF
                        </Text>
                      </View>
                      {statusText ? (
                        <Text variant="caption" weight="600" numeric>
                          {statusText}
                        </Text>
                      ) : null}
                      {delta ? (
                        <Text variant="caption" tone="textSecondary" numeric>
                          {delta}
                        </Text>
                      ) : null}
                      {option.key === "slim" && recommended === "toned" ? (
                        <Text variant="caption" tone="warning">
                          Smaller, but no firmer: no muscle built
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.actionRow}>
                      <Text
                        variant="caption"
                        weight="600"
                        tone="accent"
                        style={!isActive ? styles.hiddenAction : undefined}
                      >
                        Choose →
                      </Text>
                    </View>
                  </View>

                  {isSelected && (
                    <View
                      pointerEvents="none"
                      style={[styles.selectedRing, { borderColor: color("accent") }]}
                    />
                  )}
                </PressableScale>
              );
            }}
          />
        </View>

        {/* Effort sits in the bottom thumb zone so changing pace never covers the cards. */}
        {body.age >= ADULT_AGE && (
          <View style={[styles.effort, { borderTopColor: color("border") }]}>
            <Text variant="subhead" weight="600" style={styles.centered}>
              How hard do you want to push?
            </Text>
            <SegmentedControl
              size="md"
              options={PACES.map(paceLabel)}
              selectedOption={paceLabel(pace)}
              onChange={(picked) => {
                setPace(PACES.find((p) => paceLabel(p) === picked) ?? "standard");
              }}
            />
            <Text variant="caption" tone="textSecondary" style={styles.paceCopy}>
              {(isGainOnly ? GAIN_PACE_COPY : STANDARD_PACE_COPY)[pace]}
            </Text>
          </View>
        )}
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: space.sm,
  },
  carouselArea: {
    flex: 1,
    justifyContent: "center",
  },
  card: {
    width: "100%",
    flexDirection: "row",
    alignItems: "stretch",
    borderRadius: radius.lg,
    ...continuousCurve,
    overflow: "hidden",
  },
  image: {
    alignSelf: "stretch",
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    justifyContent: "space-between",
    gap: 2,
  },
  topGroup: {
    gap: 3,
  },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
    marginBottom: 2,
  },
  metricsGroup: {
    gap: 2,
  },
  weightRow: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    columnGap: space.xs,
  },
  actionRow: {
    paddingTop: 2,
  },
  hiddenAction: {
    opacity: 0,
  },
  selectedRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: radius.lg,
    ...continuousCurve,
    borderWidth: 2.5,
  },
  effort: {
    gap: space.sm,
    borderTopWidth: 1,
    paddingTop: space.sm,
  },
  centered: {
    textAlign: "center",
  },
  paceCopy: {
    textAlign: "center",
    minHeight: 32,
  },
});
