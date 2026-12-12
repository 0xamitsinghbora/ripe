import React, { useEffect, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlaneIcon, XIcon } from "lucide-react-native";

import AppliancePicker from "@/components/mealPlan/AppliancePicker";
import EquipmentPicker from "@/components/workout/EquipmentPicker";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { useTranslation } from "@/lib/i18n";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import {
  DEFAULT_TRAVEL_SETTINGS,
  disableTravelMode,
  enableTravelMode,
} from "@/lib/travel/travelMode";
import getColor from "@/lib/ui/getColor";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { minTouch, radius, space } from "@/lib/ui/tokens";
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

/**
 * Configure and activate temporary Travel mode (ISS-032): adapts both meals
 * and workouts strictly to what the user has while travelling without overwriting
 * home equipment, PRs, or kitchen settings.
 */
export default function TravelSheet({ visible, onClose }: Props) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const current = profile.data?.travel ?? DEFAULT_TRAVEL_SETTINGS;

  const [foodSetup, setFoodSetup] = useState<TravelFoodSetup>(current.foodSetup);
  const [appliances, setAppliances] = useState<KitchenAppliance[]>(
    current.kitchenAppliances ?? ["kettle", "fridge", "microwave"]
  );
  const [equipment, setEquipment] = useState<WorkoutEquipment[]>(() =>
    normalizeEquipment(current.workoutEquipment)
  );
  const [minutes, setMinutes] = useState<number>(current.workoutSessionMinutes ?? 30);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const saved = profile.data?.travel ?? DEFAULT_TRAVEL_SETTINGS;
    setFoodSetup(saved.foodSetup);
    setAppliances(saved.kitchenAppliances ?? ["kettle", "fridge", "microwave"]);
    setEquipment(normalizeEquipment(saved.workoutEquipment));
    setMinutes(saved.workoutSessionMinutes ?? 30);
  }, [visible, profile.data?.travel]);

  const applyTravel = async () => {
    if (busy || !profile.data) return;
    setBusy(true);
    try {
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

      const [travelMeals, travelWorkout] = await Promise.all([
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
        generatePersonalizedWorkoutPlan({
          fitnessLevel: experience === "none" ? "beginner" : experience,
          daysPerWeek: daysNum,
          focus: data.trainingFocus ?? "hypertrophy",
          goal: data.goal === "lose" ? "fat_loss" : data.goal === "gain" ? "hypertrophy" : "fitness",
          profile: updatedProfile,
          equipment,
          sessionMinutes: minutes,
        }),
      ]);

      saveActiveMealPlan(travelMeals);
      saveActiveWorkoutPlan(travelWorkout);
      Toast.show({ text: t("travel.activated"), variant: "success" });
      onClose();
    } catch {
      Toast.show({ text: t("travel.failed"), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const endTravel = () => {
    disableTravelMode();
    Toast.show({ text: t("travel.restored"), variant: "success" });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType={Platform.OS === "android" ? "fade" : "slide"}
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropPressable} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: getColor("surface"), paddingBottom: Math.max(insets.bottom + 16, 24) },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.titleWrap}>
              <View style={styles.titleIcon}>
                <PlaneIcon size={18} color={getColor("accent")} />
                <Title variant="headline" weight="400">
                  {t("travel.title")}
                </Title>
              </View>
              <Text variant="caption" color={getColor("textSecondary")}>
                {t("travel.subtitle")}
              </Text>
            </View>
            <PressableScale
              feedback="light"
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              onPress={onClose}
              style={[styles.closeButton, { backgroundColor: getColor("fill") }]}
            >
              <XIcon size={18} color={getColor("text")} />
            </PressableScale>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.block}>
              <Text variant="subhead" weight="600">
                {t("travel.foodTitle")}
              </Text>
              <View style={styles.foodChips}>
                {TRAVEL_FOOD_SETUPS.map((setup) => {
                  const isOn = foodSetup === setup;
                  return (
                    <PressableScale
                      key={setup}
                      feedback="selection"
                      onPress={() => {
                        setFoodSetup(setup);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isOn }}
                      style={[
                        styles.foodChip,
                        isOn
                          ? { backgroundColor: getColor("text"), borderColor: getColor("text") }
                          : { backgroundColor: getColor("surface"), borderColor: getColor("border") },
                      ]}
                    >
                      <Text variant="caption" weight="600" color={getColor(isOn ? "bg" : "text")}>
                        {t(`travel.food.${setup}`)}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
              <Text variant="caption" color={getColor("textSecondary")}>
                {t(`travel.foodHint.${foodSetup}`)}
              </Text>
            </View>

            {foodSetup === "kitchen" ? (
              <View style={styles.block}>
                <Text variant="subhead" weight="600">
                  {t("planGen.appliancesTitle")}
                </Text>
                <AppliancePicker value={appliances} onChange={setAppliances} />
              </View>
            ) : null}

            <View style={styles.block}>
              <Text variant="subhead" weight="600">
                {t("travel.workoutTitle")}
              </Text>
              <EquipmentPicker value={equipment} onChange={setEquipment} />
            </View>

            <View style={styles.block}>
              <Text variant="subhead" weight="600">
                {t("wequip.sessionLength")}
              </Text>
              <SegmentedControl
                options={WORKOUT_SESSION_MINUTES.map((m) => t("wequip.minutes", { count: m }))}
                selectedOption={t("wequip.minutes", { count: minutes })}
                onChange={(label) => {
                  const m = WORKOUT_SESSION_MINUTES.find((x) => t("wequip.minutes", { count: x }) === label);
                  if (m) setMinutes(m);
                }}
              />
            </View>
          </ScrollView>

          <View style={styles.actions}>
            <Button variant="primary" size="lg" disabled={busy} onPress={() => void applyTravel()}>
              <Text variant="subhead" weight="600" color={getColor("bg")}>
                {busy ? t("travel.generating") : current.active ? t("travel.update") : t("travel.start")}
              </Text>
            </Button>
            {current.active ? (
              <Button variant="secondary" size="md" disabled={busy} onPress={endTravel}>
                {t("travel.end")}
              </Button>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: getColor("black", 0.7),
      justifyContent: "flex-end",
    },
  backdropPressable: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    maxHeight: "88%",
    gap: space.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  titleIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  closeButton: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: space.lg,
    paddingBottom: space.sm,
  },
  block: {
    gap: space.xs,
  },
  foodChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  foodChip: {
    minHeight: minTouch,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
    actions: {
      gap: space.sm,
    },
  });
