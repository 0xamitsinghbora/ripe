import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import {
  getCulinaryMeta,
  getDietaryPreferenceLabel,
} from "@/lib/mealPlan/labels";
import useCheckIn from "@/lib/nutrition/useCheckIn";
import { bmiLabel, calculateBmi } from "@/lib/units/healthStandards";
import { ACTIVITY_COPY, DAILY_MOVEMENT_COPY } from "@/components/onboarding/activityOptions";
import { EXPERIENCE_COPY } from "@/components/workout/workoutOptions";
import { formatHeight } from "@/lib/units/localization";
import { formatSavedWaist, savedWaist } from "@/lib/body/startMeasurements";
import getAge from "@/lib/utils/getAge";
import { space } from "@/lib/ui/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

/**
 * The answers the plan is built from, read-only. They're changed in one place,
 * the goal flow, so this screen points there instead of editing row by row.
 */
export default function AboutYouScreen() {
  const router = useRouter();
  const data = useProfile().data;
  const { trendWeight } = useCheckIn();

  if (!data) return null;

  const bmi = calculateBmi(trendWeight ?? data.weight, data.height * 100);
  const bmiCategory = bmiLabel(bmi);
  const waist = savedWaist(data);

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle description="What your plan is built from. To change any of it, update your goal." />

        <View style={styles.body}>
          <ListSection title="Body metrics">
            <ListRow
              title="Age"
              value={`${getAge(new Date(data.birthDate))} years old`}
            />
            <ListRow
              title="Sex"
              value={
                data.sex === "male" ? "Male" : "Female"
              }
            />
            <ListRow
              title="Height"
              value={formatHeight(data.height, data.measurementSystem)}
              selectableValue
            />
            {waist ? (
              <ListRow
                title="Waist"
                value={formatSavedWaist(waist, data.measurementSystem)}
                selectableValue
              />
            ) : null}
            <ListRow
              title="BMI"
              subtitle="Asian-Indian range"
              value={`${bmi} (${bmiCategory})`}
              selectableValue
            />
          </ListSection>

          <ListSection title="Plan & preferences">
            <ListRow
              title="Exercise"
              value={ACTIVITY_COPY[data.activityLevel].label}
            />
            {data.dailyMovement ? (
              <ListRow
                title="Daily movement"
                value={DAILY_MOVEMENT_COPY[data.dailyMovement].label}
              />
            ) : null}
            {data.resistanceTrainingExperience ? (
              <ListRow
                title="Workout level"
                value={
                  data.resistanceTrainingExperience === "none"
                    ? "None"
                    : EXPERIENCE_COPY[data.resistanceTrainingExperience].label
                }
              />
            ) : null}
            {data.dietaryPreference && data.dietaryPreference !== "none" ? (
              <ListRow
                title="Diet"
                value={getDietaryPreferenceLabel(data.dietaryPreference)}
              />
            ) : null}
            {data.culinaryPreference ? (
              <ListRow
                title="Cuisine"
                value={getCulinaryMeta(data.dietaryPreference).shortLabel}
              />
            ) : null}
          </ListSection>

          <Button
            variant="secondary"
            onPress={() => {
              router.push("/app/(settings)/generateMacroTargets");
            }}
          >
            Change my goal
          </Button>
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: space["2xl"],
    paddingBottom: space["2xl"],
  },
});
