import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import FilledImage from "@/components/body/FilledImage";
import PictureCard from "@/components/body/PictureCard";
import GoalChangesCard from "@/components/goal/GoalChangesCard";
import { PACE_LABELS } from "@/components/onboarding/activityOptions";
import Chip from "@/components/ui/Chip";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import assessBody from "@/shared/body/assessBody";
import { getTwinAsset } from "@/lib/body/avatars";
import { currentGoal, directionOf, groupGoals, type GoalDirection } from "@/lib/body/goalDirections";
import { planFields, projectFor } from "@/shared/body/goalPlan";
import { ADULT_AGE, getGoalOptions, type GoalKey } from "@/lib/body/goals";
import { useProfile } from "@/lib/db/hooks";
import { completeOnboarding, planProfileFor } from "@/lib/db/repositories/profileRepository";
import { getMinBodyFat, PACES, type Pace } from "@/shared/nutrition/bodyProjection";
import { MATERNITY_GOAL_NOTE } from "@/lib/body/maternityCopy";
import { goalChanges } from "@/lib/nutrition/goalChanges";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { HEALTH_GOAL_FOCUSES, maternityOf, type HealthGoalFocus, type Profile, type ProfileData } from "@/shared/domain";
import { HEALTH_GOAL_FOCUS_LABELS } from "@/shared/progress/healthMarkers";
import { formatInteger } from "@/shared/math";

const DIRECTION_LABELS: Record<GoalDirection, string> = {
  lose: "Lose weight",
  build: "Build muscle",
  keep: "Keep weight",
};

const OPTION_LABELS: Record<GoalKey, string> = {
  stay: "Stay as I am",
  slim: "Slim",
  toned: "Toned",
  muscular: "Muscular",
  ultra_lean: "Very lean",
};

function GoalForm({ profile, data }: { profile: Profile; data: ProfileData }) {
  const router = useRouter();
  const [now] = useState(() => Date.now());
  const body = assessBody(data);
  const { sex, weight, height } = data;
  const square = height * height;
  const options = getGoalOptions({
    sex,
    bmi: weight / square,
    body,
    minBodyFat: getMinBodyFat(sex, weight, height, body.bodyFat),
    maternity: maternityOf(data),
  });
  const groups = groupGoals(options);
  const saved = currentGoal(options, data) ?? options[0];
  const savedPace = data.pace ?? "standard";
  const [pickedKey, setPickedKey] = useState<GoalKey>(saved.key);
  const [pace, setPace] = useState<Pace>(savedPace);
  const [healthFocus, setHealthFocus] = useState<HealthGoalFocus | undefined>(data.healthGoalFocus);

  const picked = options.find((o) => o.key === pickedKey) ?? saved;
  const direction = directionOf(picked.key);
  const inDirection = groups.find((g) => g.direction === direction)?.options ?? [];
  const isKeeping = direction === "keep";
  const isAdult = body.age >= ADULT_AGE;

  const projection = projectFor(data, picked, data.activityLevel, pace);
  const next: ProfileData = {
    ...data,
    ...planFields(projection),
    pace,
    goalOption: picked.key,
    goalBodyFat: picked.bodyFat,
    goalExtraMuscle: picked.extraMuscle,
    healthGoalFocus: healthFocus,
    adaptationStartedAt: data.adaptationStartedAt ?? data.phaseStartedAt ?? now,
    // A new goal: any goal already reached is behind it.
    goalReachedAt: undefined,
  };
  const preview = planProfileFor(profile, { data: next }, now);
  const isSame = picked.key === saved.key && (isKeeping || pace === savedPace) && healthFocus === data.healthGoalFocus;
  const kcal = formatInteger(preview.targets.calories);

  const save = () => {
    completeOnboarding({ data: next });
    haptic.success();
    Toast.show({ text: `Your plan is now ${kcal} kcal a day`, variant: "success" });
    router.back();
  };

  return (
    <>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.stack}>
          {maternityOf(data) ? (
            <Text variant="subhead" tone="textSecondary">
              {MATERNITY_GOAL_NOTE}
            </Text>
          ) : null}
          {isAdult ? null : (
            <Text variant="subhead" tone="textSecondary">
              You&apos;re still growing, so we don&apos;t set weight-loss goals. If you&apos;re worried about your
              weight, talk to a doctor.
            </Text>
          )}
          <View style={styles.cards} accessibilityRole="radiogroup">
            {groups.map((group) => {
              const isPicked = group.direction === direction;
              const option = isPicked ? picked : (group.options.find((o) => o.key === saved.key) ?? group.options[0]);
              const goal = projectFor(data, option, data.activityLevel, pace);
              return (
                <PictureCard
                  key={group.direction}
                  label={DIRECTION_LABELS[group.direction]}
                  selected={isPicked}
                  onPress={() => {
                    if (!isPicked) setPickedKey(option.key);
                  }}
                >
                  <FilledImage
                    source={
                      group.direction === "keep"
                        ? getTwinAsset(sex, body.bodyFat, body.muscle, weight / square)
                        : getTwinAsset(sex, goal.targetBodyFat, option.muscle, goal.targetWeight / square)
                    }
                    style={styles.figure}
                  />
                </PictureCard>
              );
            })}
          </View>

          {inDirection.length > 1 ? (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {inDirection.map((option) => (
                <Chip
                  key={option.key}
                  label={option.key === "muscular" && sex === "female" ? "Strong" : OPTION_LABELS[option.key]}
                  accessibilityRole="radio"
                  selected={option.key === picked.key}
                  onPress={() => {
                    setPickedKey(option.key);
                  }}
                />
              ))}
            </View>
          ) : null}

          {isAdult && !isKeeping ? (
            <View style={styles.pace}>
              <Text variant="caption" weight="700">
                Pace
              </Text>
              <SegmentedControl
                size="md"
                options={PACES.map((p) => PACE_LABELS[p])}
                selectedOption={PACE_LABELS[pace]}
                onChange={(label) => {
                  setPace(PACES.find((p) => PACE_LABELS[p] === label) ?? "standard");
                }}
              />
            </View>
          ) : null}

          {isSame ? null : (
            <GoalChangesCard
              changes={goalChanges(profile, preview, now)}
              note={
                pace === "fast" && !isKeeping
                  ? "Faster is harder to stick with. Most people do best on Steady."
                  : undefined
              }
            />
          )}

          <View style={styles.pace}>
            <Text variant="caption" weight="700">
              Health marker focus (optional)
            </Text>
            <View style={styles.chips}>
              {HEALTH_GOAL_FOCUSES.map((focus) => (
                <Chip
                  key={focus}
                  label={HEALTH_GOAL_FOCUS_LABELS[focus]}
                  selected={healthFocus === focus}
                  onPress={() => {
                    setHealthFocus((prev) => (prev === focus ? undefined : focus));
                  }}
                />
              ))}
            </View>
          </View>

          <ListSection>
            <ListRow
              title="Something else changed"
              subtitle="Your weight, how active you are, your health"
              onPress={() => {
                router.push("/app/(settings)/generateMacroTargets");
              }}
            />
          </ListSection>
        </View>
      </ScreenMainScrollView>
      <ScreenFooter>
        <ScreenFooterButton size="lg" onPress={isSame ? router.back : save}>
          {isSame ? "Keep my goal" : `Use ${kcal} a day`}
        </ScreenFooterButton>
      </ScreenFooter>
    </>
  );
}

/** YU-03: pick where you're going as a picture. Nothing is saved until the button. */
export default function GoalScreen() {
  const profile = useProfile();
  return (
    <ScreenMain edges={[]}>{profile.data ? <GoalForm profile={profile} data={profile.data} /> : null}</ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  cards: { flexDirection: "row", gap: space.sm },
  figure: { width: "100%", height: 140 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  pace: { gap: space.sm },
});
