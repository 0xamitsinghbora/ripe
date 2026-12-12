/**
 * Domain types shared by the app and the server.
 *
 * The app keeps user data in MMKV and syncs it to the server (see
 * docs/adr/0001-backend-server.md). The FDC food database lives on the server.
 *
 * IDs are client-generated UUID strings, so records can be created offline.
 *
 * This folder must stay dependency-free: no React Native, Expo, or Node imports.
 */

/** A locally generated identifier (UUID v4 string). */
export type LocalId = string;

/** Bilingual display text. English is always present; Spanish is optional. */
export type LocalizedText = {
  en: string;
  es?: string;
};

/**
 * Identifies the source of a food.
 *  - "fdc": USDA FoodData Central (bundled SQLite DB), keyed by numeric fdcId.
 *  - "off": Open Food Facts (fetched at scan time), keyed by barcode string.
 *  - "manual": user-entered food with hand-typed nutrition, no external source.
 */
export type FoodIdentity =
  | {
      source: "fdc";
      id: number;
      dataType: "Foundation" | "Legacy" | "Survey";
    }
  | {
      source: "off";
      id: string;
    }
  | {
      source: "manual";
      id: string;
    }
  | {
      /** IFCT 2017 (ICMR-NIN) food or INDB recipe; id is "ifct:A019" / "indb:ASC096". */
      source: "ifct" | "indb";
      id: string;
    };

/** Raw macronutrient grams per 100g (as stored for a food). */
export type MacroNutrients = {
  protein: number;
  fat: number;
  carbs: number;
};

// ---------------------------------------------------------------------------
// Per-serving computed nutrition shapes (denormalized onto meal items/meals).
// Mirrors the former convex/tables/mealItems.ts field groups.
// ---------------------------------------------------------------------------

/** Macro summary including derived calories. */
export type Macros = {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
};

/** Compact micro summary used for at-a-glance UI. */
export type Micros = {
  score: number;
  fiber: number;
  sugar: number;
  sodium: number;
};

/**
 * Full structured nutrient breakdown shown on nutrient screens. Every amount
 * is in grams except vitamin D (IU). The fields cover what meal plans track
 * (`PLAN_NUTRIENTS`), so a logged meal and a planned one count the same
 * nutrients. Keys are never renamed or removed: logged meals are stored with
 * them (see `completeNutrients` for items saved before a key existed).
 */
export type Nutrients = {
  carbs: {
    total: number;
    net: number;
    fiber: number;
    sugar: number;
    starch: number;
    sucrose: number;
    glucose: number;
    fructose: number;
    lactose: number;
    maltose: number;
    galactose: number;
    solubleFiber: number;
    insolubleFiber: number;
    resistantStarch: number;
    betaGlucan: number;
  };
  fats: {
    total: number;
    saturated: number;
    monounsaturated: number;
    polyunsaturated: number;
    trans: number;
    cholesterol: number;
    /** Linoleic acid (18:2). */
    omega6: number;
    /** Alpha-linolenic acid (18:3). */
    ala: number;
    epa: number;
    dha: number;
  };
  /** Total protein and the nine essential amino acids (plus cystine and tyrosine, which spare methionine and phenylalanine). */
  protein: {
    total: number;
    histidine: number;
    isoleucine: number;
    leucine: number;
    lysine: number;
    methionine: number;
    cystine: number;
    phenylalanine: number;
    tyrosine: number;
    threonine: number;
    tryptophan: number;
    valine: number;
  };
  vitamins: {
    a: number;
    b1: number;
    b2: number;
    b3: number;
    b5: number;
    b6: number;
    b7: number;
    b9: number;
    b12: number;
    c: number;
    d: number;
    e: number;
    k: number;
    choline: number;
  };
  minerals: {
    sodium: number;
    potassium: number;
    magnesium: number;
    calcium: number;
    iron: number;
    zinc: number;
    phosphorus: number;
    copper: number;
    manganese: number;
    selenium: number;
    iodine: number;
  };
  other: {
    water: number;
    caffeine: number;
    alcohol: number;
  };
};

// ---------------------------------------------------------------------------
// Food (read-only reference data)
// ---------------------------------------------------------------------------

/**
 * A food reference record. FDC foods come from the bundled SQLite database
 * (including their embedding); OFF foods are constructed on the fly from an
 * Open Food Facts lookup and generally have no embedding.
 */
export type Food = {
  identity: FoodIdentity;
  name: LocalizedText;
  category?: LocalizedText;
  macroNutrients: MacroNutrients;
  healthScore?: number;
  nutrients: FdcRawNutrients;
  /**
   * Optional image/text embedding for on-device food retrieval. Unused today;
   * reserved for the local CLIP-based food catalog.
   */
  embedding?: number[];
};

// ---------------------------------------------------------------------------
// Meals & meal items (user data)
// ---------------------------------------------------------------------------

export type MealStatus =
  | "pending"
  | "processing"
  | "done"
  | "error"
  | "deleted";

/**
 * When in the day / training routine a meal was eaten. Optional on every meal;
 * set explicitly for manual entries and left unset for photo/barcode logs.
 */
export type MealType =
  | "breakfast"
  | "lunch"
  | "dinner"
  | "snack"
  | "pre_workout"
  | "post_workout";

/**
 * A runner-up from photo recognition, offered as a one-tap correction.
 *
 * Stored on the meal because recognition happens once, at capture, but the
 * correction is made later on the meal screen. `label` identifies the catalog
 * entry to re-resolve against.
 */
export type MealAlternative = {
  label: string;
  score: number;
};

export type Meal = {
  id: LocalId;
  status: MealStatus;
  name?: string;
  /** Meal slot (breakfast, lunch, pre-workout, ...). Optional. */
  mealType?: MealType;
  /** Recognition runner-ups, best first. Absent for text and barcode meals. */
  alternatives?: MealAlternative[];
  /** Foods recognised but found in no food composition table, so not counted. */
  unmatched?: string[];
  /**
   * How sure photo recognition was, 0-1. Below `LOW_CONFIDENCE` the meal
   * screen asks the user to check it. Cleared once the user corrects the meal.
   */
  confidence?: number;
  /** Local file URI of the meal photo. Only meaningful on the device that took it. */
  photoUri?: string;
  /** Server-stored copy of the photo, viewable from any signed-in device. */
  photoId?: string;
  totalMacros?: Macros;
  totalMicros?: Micros;
  totalNutrients?: Nutrients;
  /**
   * How many servings were eaten (default 1). Item grams and the totals above
   * already include it: changing servings rescales every item.
   */
  servings?: number;
  /** Epoch millis; used for day/week grouping and streaks. */
  createdAt: number;
  updatedAt: number;
};

/** Photo confidence under which the meal screen asks the user to check the foods. */
export const LOW_CONFIDENCE = 0.6;

export type MealItem = {
  id: LocalId;
  mealId: LocalId;
  /** Reference to the source food (for re-lookup / dedup). */
  foodIdentity: FoodIdentity;
  /** Denormalized display name so the meal log is self-contained. */
  name: LocalizedText;
  grams: number;
  macrosPer100g: Macros;
  microsPer100g: Micros;
  nutrientsPer100g: Nutrients;
  /**
   * Oil or ghee the user picked for an oil-heavy dish; absent means medium,
   * the table value. The per-100 g numbers above already include it
   * (lib/food/oilLevel.ts).
   */
  oil?: OilAdjustment;
  /**
   * Why the meal card asks the user to glance at this item: the photo model
   * was unsure of it, or its portion guess was out of range and clamped.
   * Cleared once the user edits the item.
   */
  review?: MealItemReview;
  /**
   * Where the food is on the meal photo: [ymin, xmin, ymax, xmax], each 0-1000
   * of the photo's height/width (ISS-054). Lets the meal screen outline it.
   */
  box?: [number, number, number, number];
  /** Measured in a household vessel at a standard or learned size (ISS-058). */
  portion?: ItemPortion;
};

/** A non-default oil level (medium is the table value, so it isn't stored). */
export type OilLevelChoice = "light" | "heavy";

/** An oil level applied to an item, with the fat it added per 100 g (negative for light), so undoing it is exact. */
export type OilAdjustment = { level: OilLevelChoice; fatG: number };

export type MealItemReview = "unsure" | "portion";

/** Conditions on the Safety screen, in its order. */
export const SAFETY_CONDITIONS = [
  "pregnant",
  "breastfeeding",
  "eating_disorder",
  "kidney_disease",
  "diabetes_medication",
  "medical_care",
  // Periods stopped for three months or more, outside pregnancy and
  // menopause: a sign of eating too little for the training (RED-S, ISS-031).
  "missed_periods",
] as const;
export type SafetyCondition = (typeof SAFETY_CONDITIONS)[number];

/** Non-blocking lifestyle-managed borderline conditions (ISS-091). */
export const LIFESTYLE_CONDITIONS = ["pcos", "hypothyroidism", "prediabetes"] as const;
export type LifestyleCondition = (typeof LIFESTYLE_CONDITIONS)[number];

/**
 * Household vessels whose real size the app learns from the user's gram edits
 * (ISS-058). Spoons and cups are left out: spoons are standard, and a typed
 * "cup" and a photo "cup" mean different sizes.
 */
export const LEARNED_UNITS = ["katori", "bowl", "ladle", "glass"] as const;
export type LearnedUnit = (typeof LEARNED_UNITS)[number];

export function isLearnedUnit(unit: unknown): unit is LearnedUnit {
  return (LEARNED_UNITS as readonly unknown[]).includes(unit);
}

/**
 * The household amount an item's grams came from ("¾ katori"), and the grams
 * a standard-size vessel gives, so an edit of the grams reads as a correction
 * of that vessel's size (ISS-058).
 */
export type ItemPortion = { unit: LearnedUnit; amount: number; standardGrams: number };

/** A meal joined with its items, as consumed by screens. */
export type MealWithItems = {
  meal: Meal;
  mealItems: MealItem[];
};

// ---------------------------------------------------------------------------
// Profile & onboarding
// ---------------------------------------------------------------------------

export type Targets = {
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
};

export type ProfileData = {
  country?: string;
  measurementSystem: "metric" | "imperial";
  sex: "male" | "female";
  /** Menopause stage for female users (ISS-031). */
  menopauseStage?: MenopauseStage;
  /** Temporary travel override (ISS-032): adapts food/workout kit without erasing home setup or PRs. */
  travel?: TravelSettings;
  /** Couple / household shared kitchen link (ISS-032 / IN-06): strictly kitchen preferences, no private health/cycle data. */
  household?: HouseholdSettings;
  birthDate: number;
  activityLevel: "sedentary" | "lightly_active" | "moderately_active" | "very_active";
  /**
   * Movement outside exercise: the job or the day's routine. `activityLevel`
   * covers exercise. Unset on older profiles, which counted both together.
   */
  dailyMovement?: DailyMovement;
  resistanceTrainingExperience?: "none" | "beginner" | "intermediate" | "advanced";
  /**
   * Push-ups in a row, as a band from fewest (0) to most (3). Harder to
   * overstate than years in a gym; sets `resistanceTrainingExperience`.
   */
  pushups?: 0 | 1 | 2 | 3;
  /** Why the user is doing this, one or more; reminders quote them back. */
  motivations?: Motivation[];
  /**
   * @deprecated The single reason older profiles saved. Read through
   * `getMotivations`, which falls back to it when `motivations` is unset.
   */
  motivation?: Motivation;
  /** The "big day" motivation's date (start of that month), if they gave one. */
  eventDate?: number;
  dietaryPreference?:
    | "none"
    | "vegetarian"
    | "veg"
    | "vegan"
    | "eggetarian"
    | "no_beef"
    | "jain"
    | "pescatarian"
    | "halal"
    | "kosher";
  culinaryPreference?:
    | "auto"
    | "east_asian"
    | "mediterranean"
    | "latin_american"
    | "middle_eastern"
    | "indian"
    | "global";
  allergies?: string[];
  monthlyBudget?: string;
  /**
   * Days of the week meat, fish or eggs are eaten (0 = Sunday), for diets
   * that include them. Unset means every day.
   */
  meatDays?: number[];
  /** Foods the user doesn't want in their meal plan ("paneer", "oats"); asked when a plan is made. */
  dislikedFoods?: string[];
  /**
   * Meals a day the user picked for their plan. Unset: the ideal number for
   * their calories and goal (`idealMealsPerDay`), so it follows them as targets change.
   */
  mealsPerDay?: number;
  /** What the user can cook with; recipes use only these. Unset: never asked. */
  kitchenAppliances?: KitchenAppliance[];
  /** For Indian plans: the part of India whose food the plan leans towards. Unset: all of India. */
  indianRegion?: IndianRegion;
  /**
   * Most minutes the user has to make one meal, on weekdays and at weekends
   * (ISS-070). Unset, or a day type unset: no limit.
   */
  cookingMinutes?: { weekday?: CookingMinutes; weekend?: CookingMinutes };
  /** Who makes each meal (ISS-072). A meal left out: the user. */
  mealCooks?: Partial<Record<CookedMeal, MealCook>>;
  /**
   * Cook dinner once and eat it again at the next day's lunch (ISS-071). Only
   * with a fridge. Unset: on.
   */
  leftovers?: boolean;
  /** Everyday staples already in the kitchen (ISS-073): preferred by the planner and marked on the shopping list. */
  pantryStaples?: PantryStaple[];
  /** City pricing tier in India (ISS-078): tier1 applies 1.15x metro multiplier; tier2/unset uses 1.0x. */
  cityTier?: CityTier;
  /** Optional local INR price overrides for top-5 staples (ISS-078). */
  staplePrices?: StaplePrices;
  /** Weekend Banking opt-in: trim 150 kcal/d Mon-Fri to bank +750 kcal Saturday dinner buffer (ISS-080). */
  weekendBanking?: boolean;
  /**
   * Minutes after midnight when a new waking day starts (`0` = midnight, `360` = 06:00 AM).
   * Used by night-shift workers so post-midnight meals group into the active waking day (ISS-090).
   */
  dayRolloverMinutes?: number;
  bodyGoal?:
    | "ultra_lean"
    | "lean"
    | "fit"
    | "average"
    | "obese"
    | "severely_obese"
    | "athletic"
    | "bulky"
    | "slim"
    | "curvy";
  height: number;
  weight: number;
  neck?: number;
  waist?: number;
  hip?: number;
  /**
   * When weigh-ins first replaced the remembered onboarding weight. Unset: the
   * weight is a memory, so the goal date is a wider guess.
   */
  weighedAt?: number;
  /** Weight when the tape was last used. */
  tapeWeight?: number;
  /** Trouser waist size in inches, as the user remembers it, and their weight then. */
  trouser?: { size: number; weight: number };
  /** The picture the user said looks most like them, and their weight then. */
  look?: {
    key: "ultra_lean" | "lean" | "fit" | "average" | "obese" | "severely_obese";
    weight: number;
  };
  goal: "lose" | "maintain" | "gain";
  targetWeight: number;
  /** Body fat percent shaped on the digital twin; unset when maintaining. */
  targetBodyFat?: number;
  /** Muscle the user wants, as a training level. */
  targetMuscle?: "never" | "beginner" | "intermediate" | "advanced";
  /** Reasons not to change weight; see `isProtected`. */
  /**
   * Answers on the Safety screen, as many as apply (ISS-010); empty is "None
   * of these", undefined is not answered yet.
   */
  safety?: SafetyCondition[];
  /** Which goal body was tapped. */
  goalOption?: "stay" | "slim" | "toned" | "muscular" | "ultra_lean";
  /** Effort picked with the goal; sets how fast the plan goes. Unset is "standard". */
  pace?: "slow" | "standard" | "fast";
  /** Steps of the plan still ahead, current one first; empty once finished. */
  phases?: {
    plan: "lose" | "gain" | "recomp";
    goal: "lose" | "maintain" | "gain";
    targetWeight: number;
    weeklyRateKg: number;
    weeks?: number;
  }[];
  /** The goal body itself, so a better look at today's can plan for it again. */
  goalBodyFat?: number;
  goalExtraMuscle?: number;
  /** Steps of the plan finished so far. */
  stepsDone?: number;
  /** Times more fat loss was added after a picture or a tape. */
  extensions?: number;
  /**
   * The plan as game checkpoints. `reached` never goes back; `ahead` is
   * rebuilt from the phases whenever the plan itself changes.
   */
  journey?: {
    reached: number;
    ahead: {
      /** Expected weight here, kg. */
      weight: number;
      /** Where this stretch starts: weight, and weeks into its phase. */
      fromWeight: number;
      fromWeek: number;
      /** Weeks into its phase when it's due. */
      phaseWeek: number;
      /** `stepsDone` while its phase is the current one. */
      step: number;
      plan: "lose" | "gain" | "recomp";
      /** Weight barely moves (a recomp): reached by time, not the scale. */
      steady: boolean;
      isGoal: boolean;
    }[];
  };
  /** A step ended: ask which body looks like theirs now. */
  asksLook?: boolean;
  /** Set once the last step is done; the plan stops changing itself. */
  goalReachedAt?: number;
  /** When the current step began. */
  phaseStartedAt?: number;
  /** When the gradual protein/fibre adaptation ramp began (preserved across phase transitions). */
  adaptationStartedAt?: number;
  /** Starting protein floor (g/day) when re-anchoring a ramp after a goal change. */
  adaptationBaselineProteinG?: number;
  /** Measured burn over the formula's, for the activity it was measured at. */
  energyFactor?: {
    value: number;
    activityLevel: ProfileData["activityLevel"];
    dailyMovement?: DailyMovement;
  };
  weightChangeRate: number;
  weeklyWorkouts?: "0" | "0-2" | "3-5" | "6+";
  /** Explicit Diet + Steps Only mode hiding gym/lifting UI prompts (IN-17 / ISS-092). */
  dietStepsOnly?: boolean;
  /** Month-long Ramzan fasting mode (Sehri/Iftar/Taraweeh, evening hydration, reduced workout volume) (ISS-092). */
  ramzanMode?: boolean;
  trainingFocus?: "hypertrophy" | "strength" | "fitness";
  /** What the user can train with, asked when a workout plan is generated. */
  workoutEquipment?: WorkoutEquipment[];
  /** Minutes per workout session, asked with the equipment. Unset: 50. */
  workoutSessionMinutes?: number;
  /** Orthopedic limitations that hard-exclude contraindicated exercises (ISS-087). */
  injuries?: WorkoutInjury[];
  /** Non-blocking doctor-cleared lifestyle conditions (PCOS, controlled hypothyroidism, prediabetes) (ISS-091). */
  lifestyleConditions?: LifestyleCondition[];
};

/** Reasons a user can give for starting, asked in onboarding. */
export const DAILY_MOVEMENTS = ["desk", "walking", "on_feet", "manual"] as const;
export type DailyMovement = (typeof DAILY_MOVEMENTS)[number];

export const MOTIVATIONS = ["health", "family", "confidence", "strength", "event", "prove"] as const;
export type Motivation = (typeof MOTIVATIONS)[number];

/** Every reason the user picked, including the single one older profiles saved. */
export function getMotivations(data: {
  motivations?: Motivation[];
  motivation?: Motivation;
}): Motivation[] {
  return data.motivations ?? (data.motivation ? [data.motivation] : []);
}

/**
 * Appliances a kitchen may have. Pots, a kadai, a tawa and hand tools are
 * assumed; these are the ones that change how a dish can be cooked.
 */
export const KITCHEN_APPLIANCES = [
  "gas_stove",
  "induction",
  "pressure_cooker",
  "mixer_grinder",
  "fridge",
  "microwave",
  "oven",
  "air_fryer",
  "rice_cooker",
  "sandwich_maker",
  "kettle",
] as const;
export type KitchenAppliance = (typeof KITCHEN_APPLIANCES)[number];

/**
 * Parts of India with their own everyday food: North (Punjabi, UP, Delhi),
 * South (Tamil, Kannada, Telugu, Kerala), West (Gujarati, Maharashtrian) and
 * East (Bengali, Odia).
 */
export const INDIAN_REGIONS = ["north", "south", "west", "east"] as const;
export type IndianRegion = (typeof INDIAN_REGIONS)[number];

/** Minutes for one meal the user can pick (ISS-070); no pick means no limit. */
export const COOKING_MINUTES = [15, 30, 45, 60] as const;
export type CookingMinutes = (typeof COOKING_MINUTES)[number];

/** Meals someone else may make; snacks are always the user's (fruit, nuts, chai). */
export const COOKED_MEALS = ["breakfast", "lunch", "dinner"] as const;
export type CookedMeal = (typeof COOKED_MEALS)[number];

/**
 * Who makes a meal (ISS-072): the user, a family member, a hired cook, a
 * hostel mess or office canteen, or a tiffin service.
 */
export const MEAL_COOKS = ["self", "family", "cook", "mess", "tiffin"] as const;
export type MealCook = (typeof MEAL_COOKS)[number];

export const MENOPAUSE_STAGES = ["perimenopause", "menopause"] as const;
export type MenopauseStage = (typeof MENOPAUSE_STAGES)[number];

/** Food options while travelling (ISS-032): never alters home kitchen settings. */
export const TRAVEL_FOOD_SETUPS = ["dining_out", "kettle_no_stove", "kitchen"] as const;
export type TravelFoodSetup = (typeof TRAVEL_FOOD_SETUPS)[number];

export type TravelSettings = {
  active: boolean;
  foodSetup: TravelFoodSetup;
  kitchenAppliances?: KitchenAppliance[];
  workoutEquipment: WorkoutEquipment[];
  workoutSessionMinutes?: number;
};

/** Partner kitchen profile ONLY (ISS-032 / IN-06): zero weight, safety, or cycle fields. */
export type HouseholdPartner = {
  name: string;
  dietaryPreference: NonNullable<ProfileData["dietaryPreference"]>;
  culinaryPreference?: ProfileData["culinaryPreference"];
  allergies?: string[];
  targetCalories?: number;
};

export type HouseholdSettings = {
  enabled: boolean;
  partner?: HouseholdPartner;
};

/** Everyday Indian kitchen staples users can mark as already at home (ISS-073). */
export const PANTRY_STAPLES = [
  "atta",
  "millets",
  "besan",
  "oats",
  "white_rice",
  "brown_rice",
  "toor_dal",
  "moong_dal",
  "masoor_dal",
  "chana",
  "rajma",
  "mustard_oil",
  "groundnut_oil",
  "coconut_oil",
  "sesame_oil",
  "ghee",
  "olive_oil",
] as const;
export type PantryStaple = (typeof PANTRY_STAPLES)[number];

/** Indian city pricing tiers (ISS-078): Tier-1 metros (1.15x) vs Tier-2/3 cities (1.0x). */
export const CITY_TIERS = ["tier1", "tier2"] as const;
export type CityTier = (typeof CITY_TIERS)[number];
export const CITY_TIER_MULTIPLIER: Record<CityTier, number> = { tier1: 1.15, tier2: 1 };

/** Top-5 staples whose local INR price users can override (ISS-078). */
export const PRICED_STAPLES = ["milk", "eggs", "paneer", "chicken", "whey"] as const;
export type PricedStaple = (typeof PRICED_STAPLES)[number];
export type StaplePrices = Partial<Record<PricedStaple, number>>;

/** What most Indian homes cook with, preselected before the user says otherwise. */
export const DEFAULT_KITCHEN_APPLIANCES: KitchenAppliance[] = ["gas_stove", "pressure_cooker", "mixer_grinder", "fridge"];

/** Session lengths offered when a workout plan is generated, in minutes. */
export const WORKOUT_SESSION_MINUTES = [30, 45, 60, 75, 90] as const;
export const DEFAULT_WORKOUT_SESSION_MINUTES = 60;

/** Equipment a workout plan can use. Bodyweight is always assumed. */
export type WorkoutEquipment = "barbell" | "dumbbell" | "machine" | "cable" | "bodyweight" | "kettlebell" | "band";

/** Orthopedic limitations that hard-exclude contraindicated exercises (ISS-087). */
export const WORKOUT_INJURIES = [
  "knee_pain",
  "lower_back_injury",
  "shoulder_impingement",
  "wrist_elbow_pain",
] as const;
export type WorkoutInjury = (typeof WORKOUT_INJURIES)[number];

/**
 * Legacy profile fields used by the nutrition computation engine.
 * These are no longer part of onboarding but are derived/defaulted at computation time.
 */
export type NutritionProfileData = {
  measurementSystem: "metric" | "imperial";
  sex: "male" | "female";
  /** Menopause stage for female users (ISS-031). */
  menopauseStage?: MenopauseStage;
  /** Temporary travel override (ISS-032): adapts food/workout kit without erasing home setup or PRs. */
  travel?: TravelSettings;
  /** Couple / household shared kitchen link (ISS-032 / IN-06): strictly kitchen preferences, no private health/cycle data. */
  household?: HouseholdSettings;
  birthDate: number;
  height: number;
  weight: number;
  weightTrend: "lose" | "maintain" | "gain" | "unsure";
  weeklyWorkouts: "0-2" | "3-5" | "6+";
  activityLevel: ProfileData["activityLevel"];
  liftingExperience: "none" | "beginner" | "intermediate" | "advanced";
  cardioExperience: "none" | "beginner" | "intermediate" | "advanced";
  goal: "lose" | "maintain" | "gain";
  targetWeight: number;
  weightChangeRate: number;
  training: "none" | "lifting" | "cardio" | "both";
};

export type WeeklyCheckInSummary =
  | {
      status: "calibrated";
      previous_tdee: number;
      new_tdee: number;
      delta_tdee: number;
      trend_weight_kg: number;
      weekly_rate_kg: number;
      goal_rate_kg: number;
      new_daily_targets: {
        kcal: number;
        protein_g: number;
        carbs_g: number;
        fat_g: number;
      };
      at_calorie_floor?: boolean;
    }
  | {
      status: "insufficient_data";
      reason: "cold_start" | "low_weigh_ins" | "low_log_coverage" | "no_recent_weight";
      previous_tdee: number;
      new_tdee: number;
      delta_tdee: 0;
      trend_weight_kg?: number;
      weekly_rate_kg?: number;
      goal_rate_kg: number;
      new_daily_targets: {
        kcal: number;
        protein_g: number;
        carbs_g: number;
        fat_g: number;
      };
      at_calorie_floor?: boolean;
    };

export type Profile = {
  targets: Targets;
  hasCompletedOnboarding: boolean;
  /** Calorie targets since the plan was made, oldest first. */
  targetHistory?: { at: number; kcal: number }[];
  /** Last time the plan was made or updated itself. */
  planUpdatedAt?: number;
  /** Last time a weigh-in reminder was put off. */
  weighInAskedAt?: number;
  /** Last time a woman on a cut or hard training was asked whether her periods stopped (ISS-031). */
  periodsAskedAt?: number;
  /** Local midnights of days the user marked as not fully logged; left out of the burn. */
  incompleteDays?: number[];
  /** The tape suggestion was put off for good. */
  hasDeclinedTape?: boolean;
  /**
   * Share of calories from protein and fat, in percent, chosen by the user.
   * Carbs get the rest. Kept through automatic plan updates; unset means the
   * plan picks the split.
   */
  macroSplit?: { protein: number; fat: number };
  /** The latest automatic change, until the user has seen it. */
  planNotice?: {
    /** `stopped`: ended early because weight got too low. */
    kind: "update" | "phase" | "goal" | "stopped" | "extended";
    weight: number;
    fromKcal: number;
    toKcal: number;
    isMeasured: boolean;
    /** Where the current step leads, when it was worked out again. */
    goalWeight?: number;
    /** The first weigh-ins replaced the remembered weight. */
    calibrated?: boolean;
    /** Expected arrival at the goal before and after, when it moved. */
    fromArrival?: number;
    toArrival?: number;
    nextPlan?: "lose" | "gain" | "recomp" | "maintain";
    /** A checkpoint was passed: the latest one, of how many. */
    checkpoint?: { number: number; total: number };
    /** Calorie floor was reached, so HomeCheckIn suggests a diet break or step bump (ISS-076). */
    hitCalorieFloor?: boolean;
    /** Canonical deterministic Section 5 summary contract (ISS-077). */
    summary?: WeeklyCheckInSummary;
    /** Optional grounded explanation written by the narrator endpoint. */
    narrative?: string;
  };
  data?: ProfileData;
};

// Convenience aliases matching the former convex/tables/mealItems.ts exports,
// so existing imports can be repointed with minimal churn.
export type MacrosType = Macros;
export type MicrosType = Micros;
export type NutrientsType = Nutrients;

// ---------------------------------------------------------------------------
// Raw FDC nutrient set (per 100g), ported from the former foods table schema.
// Every field is an optional number of grams/mg/µg/IU depending on the nutrient.
// Only a subset is surfaced by lib/food/getFoodNutrients.
// ---------------------------------------------------------------------------

export type FdcRawNutrients = {
  nitrogen?: number;
  protein?: number;
  totalLipidFat?: number;
  carbohydrateByDifference?: number;
  ash?: number;
  energy?: number;
  starch?: number;
  sucrose?: number;
  glucose?: number;
  fructose?: number;
  lactose?: number;
  maltose?: number;
  alcoholEthyl?: number;
  specificGravity?: number;
  citricAcid?: number;
  malicAcid?: number;
  oxalicAcid?: number;
  pyruvicAcid?: number;
  quinicAcid?: number;
  carbohydrateBySummation?: number;
  water?: number;
  caffeine?: number;
  theobromine?: number;
  sugarsTotal?: number;
  resistantStarch?: number;
  galactose?: number;
  raffinose?: number;
  stachyose?: number;
  fiberTotalDietary?: number;
  fiberSoluble?: number;
  fiberInsoluble?: number;
  totalFatNlea?: number;
  calciumCa?: number;
  ironFe?: number;
  magnesiumMg?: number;
  phosphorusP?: number;
  potassiumK?: number;
  sodiumNa?: number;
  sulfurS?: number;
  zincZn?: number;
  cobaltCo?: number;
  copperCu?: number;
  fluorideF?: number;
  iodineI?: number;
  manganeseMn?: number;
  molybdenumMo?: number;
  seleniumSe?: number;
  vitaminAIu?: number;
  retinol?: number;
  vitaminARae?: number;
  caroteneBeta?: number;
  caroteneAlpha?: number;
  vitaminEAlphaTocopherol?: number;
  vitaminDD2D3InternationalUnits?: number;
  vitaminD2Ergocalciferol?: number;
  vitaminD3Cholecalciferol?: number;
  _25Hydroxycholecalciferol?: number;
  vitaminDD2D3?: number;
  phytoene?: number;
  phytofluene?: number;
  caroteneGamma?: number;
  zeaxanthin?: number;
  cryptoxanthinBeta?: number;
  lutein?: number;
  lycopene?: number;
  luteinZeaxanthin?: number;
  tocopherolBeta?: number;
  tocopherolGamma?: number;
  tocopherolDelta?: number;
  tocotrienolAlpha?: number;
  tocotrienolBeta?: number;
  tocotrienolGamma?: number;
  tocotrienolDelta?: number;
  boronB?: number;
  nickelNi?: number;
  cisBetaCarotene?: number;
  cisLycopene?: number;
  cisLuteinZeaxanthin?: number;
  vitaminCTotalAscorbicAcid?: number;
  thiamin?: number;
  riboflavin?: number;
  niacin?: number;
  pantothenicAcid?: number;
  vitaminB6?: number;
  biotin?: number;
  folateTotal?: number;
  vitaminB12?: number;
  cholineTotal?: number;
  vitaminKMenaquinone4?: number;
  vitaminKDihydrophylloquinone?: number;
  vitaminKPhylloquinone?: number;
  folicAcid?: number;
  folateFood?: number;
  _5MethylTetrahydrofolate5Mthf?: number;
  folateDfe?: number;
  _10FormylFolicAcid10hcofa?: number;
  _5FormyltetrahydrofolicAcid5Hcoh4?: number;
  cholineFree?: number;
  cholineFromPhosphocholine?: number;
  cholineFromPhosphotidylCholine?: number;
  cholineFromGlycerophosphocholine?: number;
  betaine?: number;
  cholineFromSphingomyelin?: number;
  tryptophan?: number;
  threonine?: number;
  isoleucine?: number;
  leucine?: number;
  lysine?: number;
  methionine?: number;
  cystine?: number;
  phenylalanine?: number;
  tyrosine?: number;
  valine?: number;
  arginine?: number;
  histidine?: number;
  alanine?: number;
  asparticAcid?: number;
  glutamicAcid?: number;
  glycine?: number;
  proline?: number;
  serine?: number;
  hydroxyproline?: number;
  cysteine?: number;
  vitaminEAdded?: number;
  vitaminB12Added?: number;
  cholesterol?: number;
  fattyAcidsTotalTrans?: number;
  fattyAcidsTotalSaturated?: number;
  sfa40?: number;
  sfa60?: number;
  sfa80?: number;
  sfa100?: number;
  sfa120?: number;
  sfa140?: number;
  sfa160?: number;
  sfa180?: number;
  sfa200?: number;
  mufa181?: number;
  pufa182?: number;
  pufa183?: number;
  pufa204?: number;
  pufa226N3Dha?: number;
  sfa220?: number;
  mufa141?: number;
  mufa161?: number;
  pufa184?: number;
  mufa201?: number;
  pufa205N3Epa?: number;
  mufa221?: number;
  pufa225N3Dpa?: number;
  tfa141T?: number;
  phytosterols?: number;
  ergosterol?: number;
  stigmasterol?: number;
  campesterol?: number;
  brassicasterol?: number;
  betaSitosterol?: number;
  campestanol?: number;
  fattyAcidsTotalMonounsaturated?: number;
  fattyAcidsTotalPolyunsaturated?: number;
  betaSitostanol?: number;
  delta5Avenasterol?: number;
  phytosterolsOther?: number;
  sfa150?: number;
  sfa170?: number;
  sfa240?: number;
  tfa161T?: number;
  tfa181T?: number;
  tfa221T?: number;
  tfa182TNotFurtherDefined?: number;
  pufa182I?: number;
  tfa182TT?: number;
  pufa182Clas?: number;
  mufa241C?: number;
  pufa202N6CC?: number;
  mufa161C?: number;
  mufa181C?: number;
  pufa182N6CC?: number;
  mufa221C?: number;
  pufa183N6CCC?: number;
  mufa171?: number;
  pufa203?: number;
  fattyAcidsTotalTransMonoenoic?: number;
  fattyAcidsTotalTransDienoic?: number;
  fattyAcidsTotalTransPolyenoic?: number;
  sfa130?: number;
  mufa151?: number;
  pufa222?: number;
  sfa110?: number;
  daidzein?: number;
  genistein?: number;
  pufa183N3CCCAla?: number;
  pufa203N3?: number;
  pufa203N6?: number;
  pufa204N6?: number;
  pufa183i?: number;
  pufa215?: number;
  pufa224?: number;
  mufa18111T181tN7?: number;
  pufa203N9?: number;
  totalSugars?: number;
  sfa50?: number;
  sfa70?: number;
  sfa90?: number;
  sfa210?: number;
  sfa230?: number;
  mufa121?: number;
  mufa141C?: number;
  mufa171C?: number;
  mufa201C?: number;
  tfa201T?: number;
  mufa221N9?: number;
  mufa221N11?: number;
  pufa182C?: number;
  tfa182T?: number;
  pufa183C?: number;
  tfa183T?: number;
  pufa203C?: number;
  pufa223?: number;
  pufa204c?: number;
  pufa205c?: number;
  pufa225C?: number;
  pufa226C?: number;
  pufa202C?: number;
  transBetaCarotene?: number;
  transLycopene?: number;
  cryptoxanthinAlpha?: number;
  totalDietaryFiberAoac201125?: number;
  highMolecularWeightDietaryFiberHmwdf?: number;
  energyAtwaterGeneralFactors?: number;
  energyAtwaterSpecificFactors?: number;
  daidzin?: number;
  genistin?: number;
  glycitin?: number;
  delta7Stigmastenol?: number;
  stigmastadiene?: number;
  ergothioneine?: number;
  betaGlucan?: number;
  vitaminD4?: number;
  ergosta7Enol?: number;
  ergosta722Dienol?: number;
  ergosta57Dienol?: number;
  verbascose?: number;
  lowMolecularWeightDietaryFiberLmwdf?: number;
  vitaminA?: number;
  glutathione?: number;
};

/** A meal item before it is attached to a meal (no ids yet). */
export type MealItemInput = Omit<MealItem, "id" | "mealId">;
