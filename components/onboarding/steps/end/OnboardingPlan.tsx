import AnimatedNumber from "@/components/ui/AnimatedNumber";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { type ProfileData } from "@/shared/domain";
import { findGoalBoost, planFields, projectGoal } from "@/lib/body/goalPlan";
import Button from "@/components/ui/Button";
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";
import { computeNutritionTargetsDetail } from "@/lib/nutrition/computeNutritionTargets";
import assessBody from "@/lib/body/assessBody";
import { addPlanTime, formatPlanTime, getPlanTimeRange, weightOnDate } from "@/lib/nutrition/planTime";
import { getCheckpoints, getDisplayCheckpoints } from "@/lib/nutrition/checkpoints";
import { continuousCurve, space, radius } from "@/lib/ui/tokens";
import { kgToLbs } from "@/lib/units/conversions";
import { formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import { WEEK_MS } from "@/shared/math";
import { createContext, useContext, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { StarIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { useOnboardingContext } from "@/context/OnboardingContext";
import PlanInfoSheet from "./PlanInfoSheet";
import useColors from "@/lib/ui/useColors";
import { PLAN_PHASE_LABELS } from "@/lib/nutrition/planPhaseLabels";
import { ACTIVITY_COPY, PACE_LABELS } from "../../activityOptions";

/**
 * "new" on first onboarding; "updated" when an existing plan is changed
 * (Change my goal), where "Congratulations! Your personalised plan is ready"
 * reads wrong.
 */
export const PlanRevealKind = createContext<"new" | "updated">("new");

export default function OnboardingPlan() {
  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  const { data, setData } = useOnboardingContext();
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
  const boost = findGoalBoost(person);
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
  const formatKg = (kg: number) => formatWeight(kg, data.measurementSystem);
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
  const boostNow = formatPlanTime(totalWeeks, spread, isWeighed);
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
    if (!(data.motivations ?? []).includes("event") || data.eventDate === undefined || data.eventDate <= now) return undefined;
    const weight = weightOnDate(data, now, data.eventDate);
    if (weight === undefined || totalWeeks === undefined) return undefined;
    const date = formatLocalDate(data.eventDate, { day: "numeric", month: "short", year: "numeric" });
    const isThere = data.eventDate >= now + totalWeeks * WEEK_MS;
    return isThere
      ? `By your big day (${date}): at your goal`
      : `By your big day (${date}): about ${formatKg(weight)}`;
  })();

  const macros = [
    { name: "Protein", grams: protein, color: color("protein"), kcal: protein * 4 },
    { name: "Carbs", grams: carbs, color: color("carbs"), kcal: carbs * 4 },
    { name: "Fat", grams: fat, color: color("fat"), kcal: fat * 9 },
  ];
  const macroKcalTotal = macros.reduce((sum, m) => sum + m.kcal, 0);

  return (
    <OnboardingStep
      eyebrow="Your blueprint"
      eyebrowTone="diet"
      title={revealKind === "updated" ? "Your plan is updated" : "Your plan is ready"}
    >
      <View style={styles.container}>
        <Surface style={styles.card}>
          <View style={styles.header}>
            <View style={[styles.targetPill, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
              <Text variant="overline" tone="diet">
                Your daily target
              </Text>
            </View>
            <PlanInfoSheet />
          </View>
          <View style={styles.calories}>
            <AnimatedNumber variant="display" value={calories} />
            <Text variant="headline" tone="textSecondary">
              kcal
            </Text>
          </View>
          <View style={[styles.macroTrack, { backgroundColor: color("fill") }]}>
            {macroKcalTotal > 0
              ? macros
                  .filter((m) => m.kcal > 0)
                  .map((m) => (
                    <View
                      key={m.name}
                      style={{
                        width: `${(m.kcal / macroKcalTotal) * 100}%`,
                        backgroundColor: m.color,
                      }}
                    />
                  ))
              : null}
          </View>
          <View style={[styles.divider, { backgroundColor: color("border") }]} />
          <View style={styles.macroRow}>
            {macros.map((m) => (
              <View key={m.name} style={styles.macro}>
                <View style={styles.macroLabel}>
                  <View style={[styles.macroDot, { backgroundColor: m.color }]} />
                  <Text variant="caption" tone="textSecondary">
                    {m.name}
                  </Text>
                </View>
                <Text variant="title2" numeric>
                  {`${Math.round(m.grams)} g`}
                </Text>
              </View>
            ))}
          </View>
        </Surface>
        {targetDetail.adaptation.isRamping &&
        (targetDetail.proteinRamping ||
          Math.round(targetDetail.fiberBand.min) < Math.round(targetDetail.fullFiberBand.min)) ? (
          <Surface style={styles.card}>
            <Text variant="headline">Gentle 3-week ramp</Text>
            <Text variant="subhead" tone="textSecondary">
              {targetDetail.proteinRamping
                ? `Protein starts at ${targetDetail.targets.protein} g and steps up to ${targetDetail.fullTargets.protein} g (alongside fibre and hydration) over 3 weeks so your digestion adjusts comfortably.`
                : `Fibre starts at ${Math.round(targetDetail.fiberBand.min)} g and steps up to ${Math.round(targetDetail.fullFiberBand.min)} g alongside hydration over 3 weeks so your digestion adjusts comfortably.`}
            </Text>
          </Surface>
        ) : null}
        {/* Right under the targets it changes, above the fold, so the new
            calories show next to the tap. Secondary, so "Get Started" stays
            the one primary button. */}
        {boost !== undefined && levelBefore === undefined && (
          <Surface style={styles.card}>
            <Text variant="headline">Want to get there faster?</Text>
            <Text variant="subhead" tone="textSecondary">
              {`You're already eating as little as is safe, so eating less won't speed this up. Moving more will: if you ${ACTIVITY_COPY[boost.level].habit}, you'll get there in ${formatPlanTime(boost.weeks, spread, isWeighed) ?? ""}${boostNow !== undefined ? ` instead of ${boostNow}` : ""}.`}
            </Text>
            <Button
              variant="secondary"
              onPress={() => {
                setLevelBefore(person.activityLevel);
                setActivity(boost.level);
              }}
            >
              I’m ready to move more
            </Button>
          </Surface>
        )}
        {levelBefore !== undefined && (
          <Surface style={styles.card}>
            <Text variant="subhead">
              {`Plan set for you to ${ACTIVITY_COPY[person.activityLevel].habit}. Your calories go up to match.`}
            </Text>
            <Text variant="subhead" weight="600" numeric>
              {[
                `Calories ${Math.round(calories)}`,
                formatPlanTime(totalWeeks, spread, isWeighed),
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
              Keep my old activity level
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
                  formatPlanTime(totalWeeks, spread, isWeighed),
                  data.pace && `Effort: ${PACE_LABELS[data.pace]}`,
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
                      ? PLAN_PHASE_LABELS[c.plan]
                      : undefined;
                  // A recomp holds weight steady: the change is in the mirror, not the scale.
                  // Changes come from the rounded weights, so the column adds up.
                  const shown = `${c.shownWeight} ${unitLabel}`;
                  const detail =
                    c.shownChange === 0
                      ? `${shown}, more muscle, less fat`
                      : `${shown} (${c.shownChange < 0 ? "−" : "+"}${Math.abs(c.shownChange)} ${unitLabel})`;
                  return (
                    <View key={c.number}>
                      {/* The title row carries its own stretch of the rail, so
                          the line runs on past it unbroken. */}
                      {phaseTitle !== undefined && (
                        <View style={styles.checkpointRow}>
                          <View style={styles.rail}>{i > 0 && <View style={styles.line} />}</View>
                          <Text variant="caption" weight="600" tone="textSecondary" style={styles.phaseTitle}>
                            {phaseTitle}
                          </Text>
                        </View>
                      )}
                      <View style={styles.checkpointRow}>
                        <View style={styles.rail}>
                          <View
                            style={[
                              styles.dot,
                              {
                                backgroundColor: c.isGoal ? color("accent") : color("bg"),
                                borderColor: c.isGoal ? color("accent") : color("border"),
                              },
                            ]}
                          >
                            {c.isGoal ? (
                              <StarIcon size={11} strokeWidth={2.5} color={color("onAccent")} fill={color("onAccent")} />
                            ) : (
                              <Text
                                variant="caption"
                                weight="700"
                                numeric
                                style={{ color: color("text") }}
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
                              ? "Goal"
                              : `Checkpoint ${c.number} · week ${c.week}`}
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
              <Text variant="subhead">{`You should get there: ${arrival}`}</Text>
            )}
            {bigDay !== undefined && (
              <Text variant="subhead" weight="600">
                {bigDay}
              </Text>
            )}
            {arrival !== undefined && !isWeighed && (
              <Text variant="subhead" tone="textSecondary">
                This is an estimate. Weigh in 3 times this week and we’ll lock in your real date.
              </Text>
            )}
          </Surface>
        )}
        {/* The estimate note already asks for weigh-ins; don't say it twice. */}
        {arrival === undefined || isWeighed ? (
          <Text variant="subhead" tone="textSecondary" style={styles.centered}>
            Weigh in a few times a week and the app adjusts everything for you.
          </Text>
        ) : null}
      </View>
    </OnboardingStep>
  );
}

const CHECKPOINT_DOT = 28;

const makeStyles = (color: ReturnType<typeof useColors>["color"]) =>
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
    backgroundColor: color("border"),
  },
  checkpointText: {
    flex: 1,
    paddingBottom: space.md,
  },
  header: {
    minHeight: 28,
    justifyContent: "center",
  },
  targetPill: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  calories: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.sm,
  },
  macroTrack: {
    height: 6,
    borderRadius: radius.full,
    overflow: "hidden",
    flexDirection: "row",
    gap: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  macroRow: {
    flexDirection: "row",
  },
  macro: {
    flex: 1,
    gap: 2,
  },
  macroLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  macroDot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
});
