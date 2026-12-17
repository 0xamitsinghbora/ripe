import type { KitchenAppliance, ProfileData, TravelFoodSetup, TravelSettings, WorkoutEquipment } from "../domain";

export const DEFAULT_TRAVEL_SETTINGS: TravelSettings = {
  active: false,
  foodSetup: "dining_out",
  kitchenAppliances: ["kettle", "fridge", "microwave"],
  workoutEquipment: ["bodyweight"],
  workoutSessionMinutes: 30,
};

const HOTEL_APPLIANCES: Record<TravelFoodSetup, KitchenAppliance[]> = {
  dining_out: ["fridge"],
  kettle_no_stove: ["kettle", "fridge", "microwave"],
  kitchen: ["gas_stove", "fridge", "microwave"],
};

/**
 * Derives a temporary ProfileData overlay for active travel mode without
 * mutating the user's home `kitchenAppliances`, `mealCooks`, `pantryStaples`, or `leftovers`.
 */
export function profileForTravel(
  baseProfile: ProfileData,
  travel: TravelSettings | undefined
): ProfileData {
  if (!travel?.active) return baseProfile;
  const setup = travel.foodSetup;
  const travelAppliances = travel.kitchenAppliances?.length
    ? travel.kitchenAppliances
    : HOTEL_APPLIANCES[setup];

  return {
    ...baseProfile,
    travel,
    kitchenAppliances: travelAppliances,
    leftovers: false,
    pantryStaples: undefined,
    cookingMinutes: undefined,
    ...(setup === "dining_out"
      ? { mealCooks: { breakfast: "mess", lunch: "mess", dinner: "mess" } }
      : { mealCooks: undefined }),
  };
}

/**
 * Resolves the effective workout kit & session duration while travelling without
 * altering home `workoutEquipment`, `workoutSessionMinutes`, or lift PRs.
 */
export function activeWorkoutKit(data: ProfileData | undefined): {
  equipment: WorkoutEquipment[] | undefined;
  sessionMinutes: number | undefined;
  isTravel: boolean;
} {
  if (data?.travel?.active) {
    return {
      equipment: data.travel.workoutEquipment,
      sessionMinutes: data.travel.workoutSessionMinutes ?? 30,
      isTravel: true,
    };
  }
  return {
    equipment: data?.workoutEquipment,
    sessionMinutes: data?.workoutSessionMinutes,
    isTravel: false,
  };
}
