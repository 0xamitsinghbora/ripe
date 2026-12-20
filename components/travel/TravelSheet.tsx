import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import ModalSheet from "@/components/ui/ModalSheet";

import AppliancePicker from "@/components/mealPlan/AppliancePicker";
import EquipmentPicker from "@/components/workout/EquipmentPicker";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ModalHeader from "@/components/ui/ModalHeader";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { cancelPlanGeneration, runPlanGeneration, usePlanGeneration } from "@/lib/plans/planGeneration";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import {
  DEFAULT_TRAVEL_SETTINGS,
  disableTravelMode,
  enableTravelMode,
} from "@/lib/travel/travelMode";
import { space } from "@/lib/ui/tokens";
import { generatePersonalizedWorkoutPlan } from "@/lib/workout/generateWorkoutPlan";
import { normalizeEquipment } from "@/lib/workout/workoutEquipment";
import {
  TRAVEL_FOOD_SETUPS,
  WORKOUT_SESSION_MINUTES,
  type KitchenAppliance,
  type TravelFoodSetup,
  type WorkoutEquipment,
} from "@/shared/domain";

type Props = {
  visible: boolean;
  onClose: () => void;
};

const FOOD_SETUP_LABELS: Record<TravelFoodSetup, string> = {
  dining_out: "Hotels / dining out",
  kettle_no_stove: "Kettle / fridge room",
  kitchen: "Full kitchen",
};

const FOOD_SETUP_DESCRIPTIONS: Record<TravelFoodSetup, string> = {
  dining_out:
    "Restaurant and canteen portions, plus protein that's easy to carry. No groceries to cook.",
  kettle_no_stove:
    "Food that needs no stove: soaked oats, curd, eggs, cheese and soya.",
  kitchen:
    "Meals for the appliances you pick below.",
};

/**
 * Configure and activate temporary Travel mode: adapts both meals
 * and workouts strictly to what the user has while travelling without overwriting
 * home equipment, PRs, or kitchen settings.
 */
export default function TravelSheet({ visible, onClose }: Props) {
  const profile = useProfile();
  const current = profile.data?.travel ?? DEFAULT_TRAVEL_SETTINGS;

  const [foodSetup, setFoodSetup] = useState<TravelFoodSetup>(
    current.foodSetup,
  );
  const [appliances, setAppliances] = useState<KitchenAppliance[]>(
    current.kitchenAppliances ?? ["kettle", "fridge", "microwave"],
  );
  const [equipment, setEquipment] = useState<WorkoutEquipment[]>(() =>
    normalizeEquipment(current.workoutEquipment),
  );
  const [minutes, setMinutes] = useState<number>(
    current.workoutSessionMinutes ?? 30,
  );
  // Travel plans are made in the background (the tabs show skeletons), so
  // the sheet closes at once; a second start waits for the first to land.
  const mealGeneration = usePlanGeneration("meal");
  const workoutGeneration = usePlanGeneration("workout");
  const busy = mealGeneration.status === "running" || workoutGeneration.status === "running";

  useEffect(() => {
    if (!visible) return;
    const saved = profile.data?.travel ?? DEFAULT_TRAVEL_SETTINGS;
    setFoodSetup(saved.foodSetup);
    setAppliances(saved.kitchenAppliances ?? ["kettle", "fridge", "microwave"]);
    setEquipment(normalizeEquipment(saved.workoutEquipment));
    setMinutes(saved.workoutSessionMinutes ?? 30);
  }, [visible, profile.data?.travel]);

  const applyTravel = () => {
    if (busy || !profile.data) return;
    const next = {
      foodSetup,
      ...(foodSetup === "kitchen" ? { kitchenAppliances: appliances } : {}),
      workoutEquipment: equipment,
      workoutSessionMinutes: minutes,
    };
    enableTravelMode(next);
    const updatedProfile = getProfile().data;
    const data = updatedProfile ?? profile.data;

    const experience = data.resistanceTrainingExperience ?? "beginner";
    const frequency = data.weeklyWorkouts ?? "3-5";
    const daysNum = frequency === "0-2" ? 2 : frequency === "6+" ? 6 : 4;

    const meals = runPlanGeneration("meal", {
      errorMessage: "Couldn't build travel plans. Try again.",
      generate: () =>
        generatePersonalizedMealPlan({
          dietaryPreference: data.dietaryPreference ?? "none",
          culinaryPreference: data.culinaryPreference ?? "auto",
          allergies: (data.allergies ?? []).filter((a) => a !== "none"),
          monthlyBudget: data.monthlyBudget ?? "moderate",
          mealsPerDay: data.mealsPerDay,
          avoidFoods: data.dislikedFoods?.length ? data.dislikedFoods : undefined,
          targetCalories: profile.targets.calories,
          targetMacros: {
            protein: profile.targets.protein,
            fat: profile.targets.fat,
            carbs: profile.targets.carbs,
          },
          profile: updatedProfile,
        }),
      save: saveActiveMealPlan,
    });
    const workout = runPlanGeneration("workout", {
      errorMessage: "Couldn't build travel plans. Try again.",
      generate: () =>
        generatePersonalizedWorkoutPlan({
          fitnessLevel: experience === "none" ? "beginner" : experience,
          daysPerWeek: daysNum,
          focus: data.trainingFocus ?? "hypertrophy",
          goal: data.goal === "lose" ? "fat_loss" : data.goal === "gain" ? "hypertrophy" : "fitness",
          profile: updatedProfile,
          equipment,
          sessionMinutes: minutes,
        }),
      save: saveActiveWorkoutPlan,
    });
    onClose();

    void Promise.all([meals, workout]).then((results) => {
      if (results.includes("superseded")) return;
      if (results.includes("failed")) Toast.show({ text: "Couldn't build travel plans. Try again.", variant: "error" });
      else Toast.show({ text: "Travel plans ready. Your home plans are kept.", variant: "success" });
    });
  };

  const endTravel = () => {
    // Travel plans still being made would land on top of the home ones.
    cancelPlanGeneration("meal");
    cancelPlanGeneration("workout");
    disableTravelMode();
    Toast.show({ text: "Home meal and workout plans restored", variant: "success" });
    onClose();
  };

  return (
    <ModalSheet visible={visible} onClose={onClose} style={styles.sheet}>
      <ModalHeader title="Travel mode" onClose={onClose} />
      <Text variant="subhead" tone="textSecondary">
        {"Meals and workouts from what you have while you're away. Your home plans and records stay as they are."}
      </Text>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Surface style={styles.block}>
          <Text variant="overline" tone="textSecondary">
            Food setup while away
          </Text>
          <View style={styles.foodChips}>
            {TRAVEL_FOOD_SETUPS.map((setup) => (
              <Chip
                key={setup}
                compact
                label={FOOD_SETUP_LABELS[setup]}
                selected={foodSetup === setup}
                accessibilityRole="radio"
                onPress={() => {
                  setFoodSetup(setup);
                }}
              />
            ))}
          </View>
          <Text variant="caption" tone="textSecondary">
            {FOOD_SETUP_DESCRIPTIONS[foodSetup]}
          </Text>
        </Surface>

        {foodSetup === "kitchen" ? (
          <Surface style={styles.block}>
            <Text variant="overline" tone="textSecondary">
              What can you cook with?
            </Text>
            <AppliancePicker value={appliances} onChange={setAppliances} />
          </Surface>
        ) : null}

        <Surface style={styles.block}>
          <Text variant="overline" tone="textSecondary">
            Workout gear during travel
          </Text>
          <EquipmentPicker value={equipment} onChange={setEquipment} />
        </Surface>

        <Surface style={styles.block}>
          <Text variant="overline" tone="textSecondary">
            Time per workout
          </Text>
          <SegmentedControl
            options={WORKOUT_SESSION_MINUTES.map((m) =>
              `${m} min`,
            )}
            selectedOption={`${minutes} min`}
            onChange={(label) => {
              const m = WORKOUT_SESSION_MINUTES.find(
                (x) => `${x} min` === label,
              );
              if (m) setMinutes(m);
            }}
          />
        </Surface>
      </ScrollView>

      <View style={styles.actions}>
        <Button
          variant="primary"
          size="lg"
          disabled={busy}
          onPress={applyTravel}
        >
          {busy ? "Building travel plans…" : current.active ? "Update travel plans" : "Start travel mode"}
        </Button>
        {current.active ? (
          <Button
            variant="secondary"
            size="md"
            disabled={busy}
            onPress={endTravel}
          >
            {"I'm back home"}
          </Button>
        ) : null}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
    sheet: {
      paddingHorizontal: space.lg,
      paddingTop: space.lg,
      maxHeight: "88%",
      gap: space.md,
    },
    scroll: {
      flexGrow: 0,
    },
    scrollContent: {
      gap: space.md,
      paddingBottom: space.sm,
    },
    block: {
      gap: space.sm,
    },
    foodChips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: space.sm,
    },
    actions: {
      gap: space.sm,
    },
  });
