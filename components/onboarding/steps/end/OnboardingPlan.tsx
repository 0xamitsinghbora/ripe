import AnimatedNumber from "@/components/ui/AnimatedNumber";
import Surface from "@/components/ui/Surface";
import FilledImage from "@/components/body/FilledImage";
import Text from "@/components/ui/Text";
import { hasLifestyleConditions, normalizeSkinConcerns, type ProfileData } from "@/shared/domain";
import { SKIN_CONCERN_COPY } from "@/shared/skin/skinFood";
import { findGoalBoost, planFields, projectGoal } from "@/shared/body/goalPlan";
import Button from "@/components/ui/Button";
import { plannedWorkouts } from "@/shared/nutrition/buildNutritionInputs";
import { answeredPerson, planTargets } from "@/lib/onboarding/planTargets";
import { bodyPictures } from "@/lib/body/goalPicture";
import assessBody from "@/shared/body/assessBody";
import { addPlanTime, formatPlanTime, getPlanTimeRange, weightOnDate } from "@/shared/nutrition/planTime";
import { getCheckpoints, getDisplayCheckpoints } from "@/shared/nutrition/checkpoints";
import { displayedWeeklyRateKg, shownWholeDelta } from "@/lib/nutrition/goalDisplay";
import { space } from "@/lib/ui/tokens";
import { kgToLbs } from "@/lib/units/conversions";
import { formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import { formatNumber, WEEK_MS } from "@/shared/math";
import { createContext, useContext, useState } from "react";
import { StyleSheet, View } from "react-native";
import { DropletsIcon, DumbbellIcon, FlagIcon, HeartPulseIcon, StarIcon } from "lucide-react-native";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { PlanFact, WorkingRow } from "./PlanRows";
import PlanInfoSheet from "./PlanInfoSheet";
import useColors from "@/lib/ui/useColors";
import { PLAN_PHASE_LABELS } from "@/lib/nutrition/planPhaseLabels";
import { ACTIVITY_COPY } from "../../activityOptions";

/**
 * "new" on first onboarding; "updated" when an existing plan is changed
 * (Change my goal), where "Congratulations! Your personalised plan is ready"
 * reads wrong.
 */
export const PlanRevealKind = createContext<"new" | "updated">("new");

export default function OnboardingPlan() {
  const { color } = useColors();
  const { data, setData } = useOnboardingContext();
  const [now] = useState(() => Date.now());
  const revealKind = useContext(PlanRevealKind);

  // Worked out here, so going back and changing an answer shows up.
  const person = answeredPerson(data);
  const { detail: targetDetail, maintenance } = planTargets(data, now);

  // Food can't safely go lower: offer to move more instead of quietly capping.
  const boost = findGoalBoost(person);
  /** The activity answered before "I'm ready to move more", so it can be undone. */
  const [levelBefore, setLevelBefore] = useState<ProfileData["activityLevel"]>();
  const setActivity = (activityLevel: ProfileData["activityLevel"]) => {
    const plan = projectGoal(person, { activityLevel });
    if (!plan) return;
    setData((prev) => ({ ...prev, ...planFields(plan), activityLevel }));
  };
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
    { name: "Protein", grams: protein, tint: "protein" },
    { name: "Carbs", grams: carbs, tint: "carbs" },
    { name: "Fat", grams: fat, tint: "fat" },
  ] as const;
  const target = Math.round(calories);
  const gap = target - maintenance;
  const weeklyRate = Math.abs(phases.at(0)?.weeklyRateKg ?? 0);
  const shownRateKg = displayedWeeklyRateKg(weeklyRate, gap);
  const hasMultiplePhases = phases.length > 1;
  const gapLabel =
    phases.at(0)?.plan === "recomp" || shownRateKg < 0.05
      ? gap < 0
        ? "To lose fat"
        : "To build muscle"
      : `${hasMultiplePhases ? "Phase 1 · " : "To "}${gap < 0 ? "lose" : "gain"} about ${formatWeight(shownRateKg, data.measurementSystem, true)} a week`;
  const goalPhase = phases.at(-1);
  const goalWeight = goalPhase?.targetWeight;
  const netToGo = goalWeight === undefined ? 0 : shownWholeDelta(data.weight, goalWeight, data.measurementSystem);
  const goalPicture = bodyPictures(person).goal;
  const planTime = formatPlanTime(totalWeeks, spread, isWeighed);
  const skinConcerns = normalizeSkinConcerns(data.skinConcerns);
  const isPcos = data.lifestyleConditions?.includes("pcos") ?? false;
  const showLifestylePlanNote = hasLifestyleConditions(data);

  return (
    <View style={styles.container}>
        <View style={styles.hero}>
          <View style={styles.heroText}>
            <View style={styles.overline}>
              <Text variant="overline" tone="textSecondary" accessibilityRole="header">
                {revealKind === "updated" ? "Your new daily target" : "Your daily target"}
              </Text>
              <PlanInfoSheet />
            </View>
            <View style={styles.calories}>
              <AnimatedNumber variant="display" value={calories} />
              <Text variant="headline" weight="700" tone="textSecondary">
                kcal
              </Text>
            </View>
          </View>
          <FilledImage source={goalPicture} style={styles.figure} />
        </View>
        <Surface style={styles.card}>
          <WorkingRow label="Your body uses" value={formatNumber(maintenance)} />
          {Math.abs(gap) >= SMALL_GAP_KCAL ? (
            <WorkingRow label={gapLabel} value={`${gap < 0 ? "−" : "+"} ${formatNumber(Math.abs(gap))}`} />
          ) : null}
          <View style={[styles.divider, { backgroundColor: color("border") }]} />
          <WorkingRow label="Your target" value={formatNumber(target)} isTotal />
        </Surface>
        <View style={styles.macroRow}>
          {macros.map((m) => (
            <Surface key={m.name} tint={m.tint} padding="md" style={styles.macro}>
              <Text variant="caption" weight="700">
                {m.name}
              </Text>
              <Text variant="title2" numeric numberOfLines={1} adjustsFontSizeToFit>
                {`${Math.round(m.grams)} g`}
              </Text>
            </Surface>
          ))}
        </View>
        <Surface style={styles.card}>
          {goalWeight !== undefined ? (
            <PlanFact
              family="fiber"
              icon={FlagIcon}
              title={`Reach ${formatKg(goalWeight)}`}
              detail={[
                Math.abs(netToGo) >= 1
                  ? `${Math.abs(netToGo)} ${unitLabel} ${hasMultiplePhases ? "net change" : `to ${netToGo < 0 ? "lose" : "gain"}`}`
                  : "Less fat, more muscle",
                arrival ?? planTime,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          ) : null}
          <PlanFact
            family="train"
            icon={DumbbellIcon}
            title={WORKOUTS_LABEL[plannedWorkouts({ activityLevel: person.activityLevel, pace: data.pace })]}
            detail="At home or in the gym"
          />
          {showLifestylePlanNote ? (
            <PlanFact
              family="water"
              icon={HeartPulseIcon}
              title={isPcos ? "PCOS-friendly balance" : "Steady metabolic balance"}
              detail="Steady pace, higher fibre, healthy fats, fewer refined carbs"
            />
          ) : null}
          {skinConcerns.length > 0 ? (
            <PlanFact
              family="protein"
              icon={DropletsIcon}
              title={`Skin focus: ${skinConcerns.map((c) => SKIN_CONCERN_COPY[c].label).join(" · ")}`}
              detail="Lower-GI meals, zinc & omega-3, simple routine in You → Skin"
            />
          ) : null}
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
              {(() => {
                const boosted = formatPlanTime(boost.weeks, spread, isWeighed) ?? "";
                const timePhrase =
                  boostNow !== undefined && boostNow !== boosted
                    ? `${boosted} instead of ${boostNow}`
                    : boosted;
                return `This is already the biggest calorie cut that's safe for you. Moving more is what speeds it up: if you ${ACTIVITY_COPY[boost.level].habit}, you'll get there in ${timePhrase}.`;
              })()}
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
        {checkpoints !== undefined && checkpoints.length > 1 && (
          <Surface style={styles.card}>
            <Text variant="headline">The way there</Text>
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
                          <View style={styles.rail}>{i > 0 && <View style={[styles.line, { backgroundColor: color("border") }]} />}</View>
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
                          {!isLast && <View style={[styles.line, { backgroundColor: color("border") }]} />}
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
          </Surface>
        )}
        {bigDay !== undefined && (
          <Text variant="subhead" weight="600" style={styles.centered}>
            {bigDay}
          </Text>
        )}
        <Text variant="caption" tone="textSecondary" style={styles.centered}>
          {arrival !== undefined && !isWeighed
            ? "This is an estimate. Weigh in weekly and we'll lock in your real date."
            : "It adjusts every week from what you actually eat and weigh."}
        </Text>
      </View>
  );
}

/** Too small to be worth a line of its own. */
const SMALL_GAP_KCAL = 25;

const WORKOUTS_LABEL = {
  "0-2": "Up to 2 workouts a week",
  "3-5": "3 to 5 workouts a week",
  "6+": "6 or more workouts a week",
} as const;

const CHECKPOINT_DOT = 28;

const styles = StyleSheet.create({
  container: { gap: space.md },
  centered: { textAlign: "center" },
  card: { gap: space.md },
  hero: { flexDirection: "row", alignItems: "flex-end", height: 150 },
  heroText: { flex: 1, minWidth: 0, paddingBottom: space.sm },
  figure: { width: 96, height: 150 },
  overline: { flexDirection: "row", alignItems: "center", gap: space.sm },
  calories: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  divider: { height: StyleSheet.hairlineWidth },
  macroRow: { flexDirection: "row", gap: space.sm },
  macro: { flex: 1, gap: 2 },
  phaseTitle: { flex: 1, paddingBottom: space.xs },
  checkpointRow: { flexDirection: "row", gap: space.md },
  rail: { width: CHECKPOINT_DOT, alignItems: "center" },
  dot: {
    width: CHECKPOINT_DOT,
    height: CHECKPOINT_DOT,
    borderRadius: CHECKPOINT_DOT / 2,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  line: { flex: 1, width: 2, minHeight: space.sm },
  checkpointText: { flex: 1, paddingBottom: space.md },
});
