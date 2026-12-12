import CircularProgress from "@/components/ui/CircularProgress";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import getColor from "@/lib/ui/getColor";
import { activeConditions, isProtected, safetyGate } from "@/lib/body/safety";
import SafetyNotice from "@/components/ui/SafetyNotice";
import { getMotivations, type ProfileData } from "@/lib/db/types";
import { findGoalBoost, planFields, projectGoal } from "@/lib/body/goalPlan";
import Button from "@/components/ui/Button";
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";
import { computeNutritionTargetsDetail } from "@/lib/nutrition/computeNutritionTargets";
import assessBody from "@/lib/body/assessBody";
import { addPlanTime, formatPlanTime, getPlanTimeRange, weightOnDate } from "@/lib/nutrition/planTime";
import { getCheckpoints, getDisplayCheckpoints } from "@/lib/nutrition/checkpoints";
import { space, radius, typeScale } from "@/lib/ui/tokens";
import kgToLbs from "@/lib/units/kgToLbs";
import { formatLocalDate } from "@/lib/units/temporal";
import { createContext, useContext, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { StarIcon } from "lucide-react-native";
import AnimateableText from "react-native-animateable-text";
import { useAnimatedProps, useDerivedValue } from "react-native-reanimated";
import OnboardingStep from "../../OnboardingStep";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import calcRatio from "@/lib/utils/calcRatio";
import { useOnboardingContext } from "@/context/OnboardingContext";
import PlanInfoSheet from "./PlanInfoSheet";
import { detectUserCountry } from "@/lib/units/countries";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { useTranslation } from "@/lib/i18n";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import MedicalDisclaimer from "@/components/ui/MedicalDisclaimer";

/**
 * "new" on first onboarding; "updated" when an existing plan is changed
 * (Change my goal), where "Congratulations! Your personalised plan is ready"
 * reads wrong.
 */
export const PlanRevealKind = createContext<"new" | "updated">("new");

type MacroCardProps = {
  name: string;
  amount: number;
  ratio: number;
  formatAmount: (amount: number) => string;
  color: string;
};

function MacroCard({
  name,
  amount,
  ratio,
  formatAmount,
  color,
}: MacroCardProps) {
  const styles = useThemedStyles(makeStyles);
  // Quick and eased out: a slow count-up read as targets lower than they are.
  const progress = useProgress({ duration: 600, settle: true });
  const progressRatio = useDerivedValue(() => ratio * progress.value);

  const animatedProps = {
    weightText: useAnimatedProps(() => ({
      text: formatAmount(Math.round(amount * progress.value)),
    })),
  };

  return (
    <View style={styles.macroCard}>
      <Text variant="caption" weight="600" numberOfLines={1} adjustsFontSizeToFit style={styles.macroName}>
        {name}
      </Text>
      <View style={styles.macroAmountContainer}>
        <AnimateableText
          animatedProps={animatedProps.weightText}
          style={styles.macroAmountText}
        />
        <CircularProgress progress={progressRatio} color={color} />
      </View>
    </View>
  );
}

export default function OnboardingPlan() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());
  const revealKind = useContext(PlanRevealKind);

  // Worked out here, so going back and changing an answer shows up.
  const person = {
    ...data,
    sex: data.sex ?? "male",
    activityLevel: data.activityLevel ?? "moderately_active",
    goal: data.goal ?? "maintain",
  };
  const inputs = buildNutritionInputs(
    {
      ...person,
      adaptationStartedAt: data.adaptationStartedAt ?? data.phaseStartedAt ?? now,
    },
    now,
  );

  // Food can't safely go lower: offer to move more instead of quietly capping.
  const boost = isProtected(data) ? undefined : findGoalBoost(person);
  /** The activity answered before "I'm ready to move more", so it can be undone. */
  const [levelBefore, setLevelBefore] = useState<ProfileData["activityLevel"]>();
  const setActivity = (activityLevel: ProfileData["activityLevel"]) => {
    const plan = projectGoal(person, { activityLevel });
    if (!plan) return;
    setData((prev) => ({ ...prev, ...planFields(plan), activityLevel }));
  };
  const targetDetail = computeNutritionTargetsDetail(inputs);
  const { calories, carbs, protein, fat } = targetDetail.targets;
  const body = assessBody(data);
  const spread = (body.high - body.low) / 2;
  const isWeighed = data.weighedAt !== undefined;

  const isMetric = data.measurementSystem !== "imperial";
  // Whole numbers, as on the goal screen, so both show the same weights.
  const formatKg = (kg: number) =>
    isMetric ? `${Math.round(kg)} kg` : `${Math.round(kgToLbs(kg))} lbs`;
  const phases = data.phases ?? [];
  const steps = phases.map((phase, i) => ({
    ...phase,
    from: i === 0 ? data.weight : phases[i - 1].targetWeight,
  }));
  const toShown = (kg: number) => (isMetric ? kg : kgToLbs(kg));
  const unitLabel = isMetric ? "kg" : "lbs";
  const rawCheckpoints = getCheckpoints(data.weight, phases);
  const checkpoints = rawCheckpoints && getDisplayCheckpoints(data.weight, rawCheckpoints, toShown);
  const totalWeeks = phases.reduce<number | undefined>(
    (sum, p) => (sum === undefined || p.weeks === undefined ? undefined : sum + p.weeks),
    0,
  );
  const boostNow = formatPlanTime(t, totalWeeks, spread, isWeighed);
  // From the same rounded range as the "8–12 months" text, so the dates
  // never disagree with it by a month.
  const arrival = (() => {
    if (totalWeeks === undefined || totalWeeks === 0) return undefined;
    const { low, high, unit } = getPlanTimeRange(totalWeeks, spread, isWeighed);
    const month = (count: number) =>
      formatLocalDate(addPlanTime(now, count, unit), { month: "short", year: "numeric" });
    return [...new Set([low, high].map(month))].join(" – ");
  })();

  // "A big day": where the plan puts them by that month.
  const bigDay = (() => {
    if (!getMotivations(data).includes("event") || data.eventDate === undefined || data.eventDate <= now) return undefined;
    const weight = weightOnDate(data, now, data.eventDate);
    if (weight === undefined || totalWeeks === undefined) return undefined;
    const date = formatLocalDate(data.eventDate, { month: "short", year: "numeric" });
    const isThere = data.eventDate >= now + totalWeeks * 7 * 24 * 60 * 60 * 1000;
    return isThere
      ? t("planReveal.bigDayGoal", { date })
      : t("planReveal.bigDay", { date, weight: formatKg(weight) });
  })();

  const macros = useMemo(
    () => [
      {
        name: t("nutrition.calories"),
        amount: calories,
        ratio: 1,
        color: getColor("text"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}`;
        },
      },
      {
        name: t("nutrition.carbs"),
        amount: carbs,
        ratio: calcRatio(macrosToKcal({ carbs }), calories),
        color: getColor("carbs"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}g`;
        },
      },
      {
        name: t("nutrition.protein"),
        amount: protein,
        ratio: calcRatio(macrosToKcal({ protein }), calories),
        color: getColor("protein"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}g`;
        },
      },
      {
        name: t("nutrition.fat"),
        amount: fat,
        ratio: calcRatio(macrosToKcal({ fat }), calories),
        color: getColor("fat"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}g`;
        },
      },
    ],
    [calories, carbs, protein, fat, getColor, t]
  );

  // Safety gates (ISS-021/022): no calorie or macro prescriptions and no
  // weight timeline; who guides them instead.
  const gate = safetyGate(data);
  if (gate !== undefined) {
    return (
      <OnboardingStep title={t(revealKind === "updated" ? "creatingPlan.updated" : "creatingPlan.ready")}>
        <View style={styles.container}>
          <SafetyNotice gate={gate} missedPeriods={activeConditions(data).includes("missed_periods")} />
          <MedicalDisclaimer style={{ alignSelf: "stretch" }} />
        </View>
      </OnboardingStep>
    );
  }

  return (
    <OnboardingStep title={t(revealKind === "updated" ? "creatingPlan.updated" : "creatingPlan.ready")}>
      <View style={styles.container}>
        <View style={styles.recommendationsContainer}>
          <View style={styles.header}>
            <PlanInfoSheet country={data.country ?? detectUserCountry().code} />
            <Title variant="headline" weight="400" style={{ marginRight: 22 }}>
              {t("creatingPlan.dailyRecommendations")}
            </Title>
          </View>
          {/* One row of four small rings: two rows of big squares pushed the
              arrival date and the disclaimer below the button on a
              1080x2400 phone. */}
          <View style={styles.macroRow}>
            {macros.map((item) => (
              <MacroCard key={`macros-${item.name}-${item.amount}`} {...item} />
            ))}
          </View>
        </View>
        {targetDetail.adaptation.isRamping &&
        (targetDetail.proteinRamping ||
          Math.round(targetDetail.fiberBand.min) < Math.round(targetDetail.fullFiberBand.min)) ? (
          <Surface style={styles.card}>
            <Text variant="headline">{t("planReveal.rampTitle")}</Text>
            <Text variant="subhead" tone="textSecondary">
              {targetDetail.proteinRamping
                ? t("planReveal.rampProteinAndFiber", {
                    start: targetDetail.targets.protein,
                    full: targetDetail.fullTargets.protein,
                  })
                : t("planReveal.rampFiberOnly", {
                    fiberStart: Math.round(targetDetail.fiberBand.min),
                    fiberFull: Math.round(targetDetail.fullFiberBand.min),
                  })}
            </Text>
          </Surface>
        ) : null}
        {/* Right under the targets it changes, above the fold, so the new
            calories show next to the tap. Secondary, so "Get Started" stays
            the one primary button (ISS-015). */}
        {boost !== undefined && levelBefore === undefined && (
          <Surface style={styles.card}>
            <Text variant="headline">{t("twinGoal.boost.title")}</Text>
            <Text variant="subhead" tone="textSecondary">
              {boostNow !== undefined
                ? t("twinGoal.boost.body", {
                    activity: t(`twinGoal.boost.levels.${boost.level}`),
                    faster: formatPlanTime(t, boost.weeks, spread, isWeighed) ?? "",
                    now: boostNow,
                  })
                : t("twinGoal.boost.bodyNoNow", {
                    activity: t(`twinGoal.boost.levels.${boost.level}`),
                    faster: formatPlanTime(t, boost.weeks, spread, isWeighed) ?? "",
                  })}
            </Text>
            <Button
              variant="secondary"
              onPress={() => {
                setLevelBefore(person.activityLevel);
                setActivity(boost.level);
              }}
            >
              {t("twinGoal.boost.accept")}
            </Button>
          </Surface>
        )}
        {levelBefore !== undefined && (
          <Surface style={styles.card}>
            <Text variant="subhead">
              {t("twinGoal.boost.done", { activity: t(`twinGoal.boost.levels.${person.activityLevel}`) })}
            </Text>
            <Text variant="subhead" weight="600" numeric>
              {[
                `${t("nutrition.calories")} ${Math.round(calories)}`,
                formatPlanTime(t, totalWeeks, spread, isWeighed),
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            <Button
              variant="ghost"
              onPress={() => {
                setActivity(levelBefore);
                setLevelBefore(undefined);
              }}
            >
              {t("twinGoal.boost.undo")}
            </Button>
          </Surface>
        )}
        {steps.length > 0 && (
          <Surface style={styles.card}>
            {/* The whole plan first, worked out as the goal card does, so the
                two screens agree; then each phase by name. */}
            <View>
              <Text variant="headline" numeric>
                {`${formatKg(data.weight)} → ${formatKg(steps[steps.length - 1].targetWeight)}`}
              </Text>
              <Text variant="subhead" tone="textSecondary" numeric>
                {[
                  formatPlanTime(t, totalWeeks, spread, isWeighed),
                  data.pace && t("planReveal.effort", { effort: t(`twinGoal.effort.${data.pace}`) }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
            {checkpoints !== undefined && checkpoints.length > 1 && (
              <View>
                {checkpoints.map((c, i) => {
                  const isLast = i === checkpoints.length - 1;
                  // A phase's name heads its first checkpoint, when there are several phases.
                  const phaseTitle =
                    steps.length > 1 && (i === 0 || checkpoints[i - 1].phaseIndex !== c.phaseIndex)
                      ? t(`twinGoal.plan.${c.plan}`)
                      : undefined;
                  // A recomp holds weight steady: the change is in the mirror, not the scale.
                  // Changes come from the rounded weights, so the column adds up (ISS-006).
                  const shown = `${c.shownWeight} ${unitLabel}`;
                  const detail =
                    c.shownChange === 0
                      ? t("planReveal.checkpointSteady", { weight: shown })
                      : `${shown} (${c.shownChange < 0 ? "−" : "+"}${Math.abs(c.shownChange)} ${unitLabel})`;
                  return (
                    <View key={c.number}>
                      {/* The title row carries its own stretch of the rail, so
                          the line runs on past it unbroken (ISS-015). */}
                      {phaseTitle !== undefined && (
                        <View style={styles.checkpointRow}>
                          <View style={styles.rail}>{i > 0 && <View style={styles.line} />}</View>
                          <Text variant="caption" weight="600" tone="textSecondary" style={styles.phaseTitle}>
                            {phaseTitle.toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={styles.checkpointRow}>
                        <View style={styles.rail}>
                          <View
                            style={[
                              styles.dot,
                              {
                                backgroundColor: c.isGoal ? getColor("accent") : getColor("bg"),
                                borderColor: c.isGoal ? getColor("accent") : getColor("border"),
                              },
                            ]}
                          >
                            {c.isGoal ? (
                              <StarIcon size={11} strokeWidth={2.5} color={getColor("onAccent")} fill={getColor("onAccent")} />
                            ) : (
                              <Text
                                variant="caption"
                                weight="700"
                                numeric
                                style={{ color: getColor("text") }}
                              >
                                {String(c.number)}
                              </Text>
                            )}
                          </View>
                          {!isLast && <View style={styles.line} />}
                        </View>
                        <View style={styles.checkpointText}>
                          <Text variant="subhead" weight="600" numeric>
                            {c.isGoal
                              ? t("planReveal.checkpointGoal")
                              : t("planReveal.checkpoint", { number: c.number, week: c.week })}
                          </Text>
                          <Text variant="subhead" tone="textSecondary" numeric>
                            {detail}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
            {arrival !== undefined && (
              <Text variant="subhead">{t("planReveal.arrival", { date: arrival })}</Text>
            )}
            {bigDay !== undefined && (
              <Text variant="subhead" weight="600">
                {bigDay}
              </Text>
            )}
            {arrival !== undefined && !isWeighed && (
              <Text variant="subhead" tone="textSecondary">
                {t("planReveal.estimate")}
              </Text>
            )}
          </Surface>
        )}
        {/* The estimate note already asks for weigh-ins; don't say it twice. */}
        {arrival === undefined || isWeighed ? (
          <Text variant="subhead" tone="textSecondary" style={styles.centered}>
            {t("planReveal.auto")}
          </Text>
        ) : null}
        <MedicalDisclaimer style={{ alignSelf: "stretch" }} />
      </View>
    </OnboardingStep>
  );
}

const CHECKPOINT_DOT = 28;

const makeStyles = () =>
  StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.md,
  },
  centered: {
    textAlign: "center",
  },
  card: {
    width: "100%",
    gap: space.md,
  },
  phaseTitle: {
    flex: 1,
    paddingBottom: space.xs,
    letterSpacing: 0.5,
  },
  checkpointRow: {
    flexDirection: "row",
    gap: space.md,
  },
  rail: {
    width: CHECKPOINT_DOT,
    alignItems: "center",
  },
  dot: {
    width: CHECKPOINT_DOT,
    height: CHECKPOINT_DOT,
    borderRadius: CHECKPOINT_DOT / 2,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  line: {
    flex: 1,
    width: 2,
    minHeight: space.sm,
    backgroundColor: getColor("border"),
  },
  checkpointText: {
    flex: 1,
    paddingBottom: space.md,
  },
  recommendationsContainer: {
    backgroundColor: getColor("fill"),
    width: "100%",
    padding: space.md,
    borderRadius: radius.md,
  },
  header: {
    gap: 2,
    paddingBottom: space.md,
  },
  macroRow: {
    flexDirection: "row",
    gap: space.sm,
  },
  macroCard: {
    backgroundColor: getColor("bg"),
    flex: 1,
    paddingVertical: space.sm,
    paddingHorizontal: 4,
    borderRadius: radius.md,
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("border"),
  },
  macroName: {
    textAlign: "center",
  },
  macroAmountContainer: {
    width: "100%",
    height: 64,
    alignItems: "center",
    justifyContent: "center",
  },
  macroAmountText: {
    fontSize: typeScale.subhead.fontSize,
    position: "absolute",
    fontWeight: "700",
    color: getColor("text"),
    includeFontPadding: false,
  },
});
