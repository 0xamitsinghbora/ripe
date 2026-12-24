import { StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import FestivalPicker from "@/components/goal/FestivalPicker";
import MacroTargetRow from "@/components/goal/MacroTargetRow";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Stepper from "@/components/ui/Stepper";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { useProfile } from "@/lib/db/hooks";
import {
  resetTargets,
  restoreTargets,
  setHoldsTargets,
  setTargets,
  updateProfileData,
} from "@/lib/db/repositories/profileRepository";
import { MATERNITY_TARGET_NOTE } from "@/lib/body/maternityCopy";
import { maternityOf } from "@/shared/domain";
import { calorieRange } from "@/lib/nutrition/calorieRange";
import { isCustom } from "@/lib/nutrition/customTargets";
import { macroRange, rebalanceMacros, withCalories, type Macro } from "@/lib/nutrition/rebalanceMacros";
import { proteinReason, targetsNote } from "@/lib/nutrition/targetReasons";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { formatInteger } from "@/shared/math";
import {
  adjustSleepTarget,
  adjustStepsTarget,
  resolveSleepTarget,
  resolveStepsTarget,
  type TargetFeedback,
} from "@/shared/progress/dailyTargets";

const KCAL_STEP = 50;
const kcal = (n: number) => formatInteger(n);

/** YU-02: how the day's numbers were made, and a nudge either way. Every tap saves. */
export default function TargetsScreen() {
  const profile = useProfile();
  const { data, targets } = profile;
  if (!data) return null;

  const range = calorieRange(data);
  const maternity = maternityOf(data);
  const shown = {
    calories: Math.round(targets.calories),
    protein: Math.round(targets.protein),
    carbs: Math.round(targets.carbs),
    fat: Math.round(targets.fat),
  };

  const stepCalories = (dir: 1 | -1) => {
    // To the next round number, so 2,113 goes to 2,100 and 2,150.
    const next = dir > 0 ? Math.floor(shown.calories / KCAL_STEP + 1) * KCAL_STEP : Math.ceil(shown.calories / KCAL_STEP - 1) * KCAL_STEP;
    if (dir < 0 && next < range.min) {
      haptic.warning();
      Toast.show({ text: `${kcal(range.min)} is the lowest we suggest for you.` });
      if (shown.calories > range.min) setTargets(withCalories(shown, range.min));
      return;
    }
    if (dir > 0 && next > range.max) {
      haptic.warning();
      Toast.show({ text: `${kcal(range.max)} is the most we suggest for you.` });
      return;
    }
    setTargets(withCalories(shown, next));
  };
  const stepMacro = (macro: Macro) => (grams: number) => {
    setTargets(rebalanceMacros(shown, { macro, grams }));
  };

  const reset = () => {
    const before = resetTargets();
    if (!before) return;
    Toast.show({
      text: "Back to the suggested targets",
      action: {
        label: "Undo",
        onPress: () => {
          restoreTargets(before);
        },
      },
    });
  };

  const stepsTarget = resolveStepsTarget(data);
  const sleepTarget = resolveSleepTarget(data);
  const onStepsFeedback = (feedback: TargetFeedback) => {
    const next = adjustStepsTarget(stepsTarget, feedback);
    updateProfileData({ ...data, stepsTarget: next });
    trackEvent("fitness_target_updated", { target: "steps", feedback });
    haptic.selection();
    Toast.show({ text: `Daily steps adjusted to ${formatInteger(next)}` });
  };
  const onSleepFeedback = (feedback: TargetFeedback) => {
    const next = adjustSleepTarget(sleepTarget, feedback);
    updateProfileData({ ...data, sleepTargetHours: next });
    trackEvent("fitness_target_updated", { target: "sleep", feedback });
    haptic.selection();
    Toast.show({ text: `Sleep target adjusted to ${next.toFixed(1)} h` });
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <Surface style={styles.calories}>
            <View style={styles.number}>
              <Text variant="caption" weight="600" tone="textSecondary">
                Calories
              </Text>
              <AnimatedNumber variant="title1" weight="800" value={shown.calories} />
            </View>
            <Stepper
              value={shown.calories}
              label={String(KCAL_STEP)}
              valueText={`${kcal(shown.calories)} kcal`}
              accessibilityLabel="Calories"
              onDecrement={() => {
                stepCalories(-1);
              }}
              onIncrement={() => {
                stepCalories(1);
              }}
            />
          </Surface>

          <ListSection>
            <MacroTargetRow
              family="protein"
              name="Protein"
              reason={proteinReason(shown.protein, data)}
              grams={shown.protein}
              step={5}
              range={macroRange(shown, "protein")}
              onChange={stepMacro("protein")}
            />
            <MacroTargetRow
              family="carbs"
              name="Carbs"
              reason="What is left after protein and fat"
              grams={shown.carbs}
              step={10}
              range={macroRange(shown, "carbs")}
              onChange={stepMacro("carbs")}
            />
            <MacroTargetRow
              family="fat"
              name="Fat"
              reason={`${Math.round((shown.fat * 900) / shown.calories)}% of calories`}
              grams={shown.fat}
              step={5}
              range={macroRange(shown, "fat")}
              onChange={stepMacro("fat")}
            />
          </ListSection>

          <ListSection title="Activity & recovery (auto-set)">
            <View style={styles.autoRow}>
              <View style={styles.autoHead}>
                <View style={styles.number}>
                  <Text weight="700">Daily steps</Text>
                  <Text variant="caption" tone="textSecondary">
                    {data.stepsTarget === undefined ? "Set automatically from your goal" : "Adjusted from your feedback"}
                  </Text>
                </View>
                <Text variant="headline" weight="800" numeric>
                  {formatInteger(stepsTarget)}
                </Text>
              </View>
              <View style={styles.feedbackChips}>
                <Chip
                  label="Not possible"
                  onPress={() => {
                    onStepsFeedback("too_high");
                  }}
                />
                <Chip
                  label="Too easy"
                  onPress={() => {
                    onStepsFeedback("easy");
                  }}
                />
              </View>
            </View>
            <View style={styles.autoRow}>
              <View style={styles.autoHead}>
                <View style={styles.number}>
                  <Text weight="700">Sleep</Text>
                  <Text variant="caption" tone="textSecondary">
                    {data.sleepTargetHours === undefined ? "Set automatically for recovery" : "Adjusted from your feedback"}
                  </Text>
                </View>
                <Text variant="headline" weight="800" numeric>
                  {`${sleepTarget.toFixed(1)} h`}
                </Text>
              </View>
              <View style={styles.feedbackChips}>
                <Chip
                  label="Not possible"
                  onPress={() => {
                    onSleepFeedback("too_high");
                  }}
                />
                <Chip
                  label="Need more"
                  onPress={() => {
                    onSleepFeedback("easy");
                  }}
                />
              </View>
            </View>
          </ListSection>

          {/* Nothing moves calories around while pregnant or breastfeeding. */}
          {maternity ? null : (
            <>
              <ListSection>
                <ListRow
                  title="Adjust automatically"
                  subtitle="When your weight trend shows a change"
                  trailing={
                    <Switch
                      value={!profile.holdsTargets}
                      accessibilityLabel="Adjust automatically"
                      onValueChange={(on) => {
                        setHoldsTargets(!on);
                      }}
                    />
                  }
                />
                <ListRow
                  title="Weekend banking"
                  subtitle="Eat up to 150 less on weekdays, more on Saturday"
                  trailing={
                    <Switch
                      value={data.weekendBanking === true}
                      accessibilityLabel="Weekend banking"
                      onValueChange={(weekendBanking) => {
                        updateProfileData({ ...data, weekendBanking });
                      }}
                    />
                  }
                />
              </ListSection>

              <FestivalPicker />
            </>
          )}

          <Surface tone="fill">
            <Text variant="subhead" weight="500" tone="textSecondary" numeric>
              {maternity ? MATERNITY_TARGET_NOTE : targetsNote(shown.calories, range, data.measurementSystem)}
            </Text>
          </Surface>

          {isCustom(profile) ? (
            <Button variant="text" onPress={reset}>
              Reset to suggested
            </Button>
          ) : null}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  calories: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  number: { flex: 1, minWidth: 0 },
  autoRow: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm },
  autoHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  feedbackChips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
});
