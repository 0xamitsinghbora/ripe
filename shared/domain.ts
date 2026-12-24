/**
 * Domain types shared by the app and the server.
 *
 * The app keeps user data locally in MMKV. The FDC food database lives on the server.
 *
 * IDs are client-generated UUID strings, so records can be created offline.
 *
 * This folder must stay dependency-free: no React Native, Expo, or Node imports.
 */

/** A locally generated identifier (UUID v4 string). */
type LocalId = string;

/**
 * Identifies the source of a food.
 *  - "fdc": USDA FoodData Central (server-side binary DB), keyed by numeric fdcId.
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
 * nutrients.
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
    /**
     * Trace minerals few food tables measure. Left out when no source has a
     * value, so "no data" stays apart from a measured 0.
     */
    chromium?: number;
    molybdenum?: number;
    chloride?: number;
    fluoride?: number;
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
 * A food reference record. FDC foods come from the server's binary food
 * database; OFF foods are constructed on the fly from an Open Food Facts
 * lookup.
 */
export type Food = {
  identity: FoodIdentity;
  name: string;
  category?: string;
  macroNutrients: MacroNutrients;
  healthScore?: number;
  nutrients: FdcRawNutrients;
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
  /**
   * Filled in for a day the user missed, from their usual meals ("Mostly my
   * usual meals" after a break). Shown as estimated; doesn't extend a streak.
   */
  estimated?: true;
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
  name: string;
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
   * of the photo's height/width. Lets the meal screen outline it.
   */
  box?: [number, number, number, number];
  /** Measured in a household vessel at a standard or learned size. */
  portion?: ItemPortion;
};

/** A non-default oil level (medium is the table value, so it isn't stored). */
type OilLevelChoice = "light" | "heavy";

/** An oil level applied to an item, with the fat it added per 100 g (negative for light), so undoing it is exact. */
type OilAdjustment = { level: OilLevelChoice; fatG: number };

export type MealItemReview = "unsure" | "portion";

export const EXPERIENCE_LEVELS = ["none", "beginner", "intermediate", "advanced"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
export const WEEKLY_FREQUENCIES = ["0", "0-2", "3-5", "6+"] as const;
export type WeeklyFrequency = (typeof WEEKLY_FREQUENCIES)[number];
export const TRAINING_FOCUSES = ["hypertrophy", "strength", "fitness"] as const;
export type TrainingFocus = (typeof TRAINING_FOCUSES)[number];

/** Diet + Steps Only: no gym days, so no lifting plan or prompts. */
export function isStepsOnly(data: Pick<ProfileData, "weeklyWorkouts">): boolean {
  return data.weeklyWorkouts === "0";
}

/** How much deliberate exercise or sport, from none to most days. */
export const ACTIVITY_LEVELS = ["sedentary", "lightly_active", "moderately_active", "very_active"] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];

export type Goal = "lose" | "maintain" | "gain";
/** What one stretch of the plan does: a goal, or "recomp" (lose fat and build muscle at a steady weight). */
export type PlanPhase = Goal | "recomp";

export type MeasurementSystem = "metric" | "imperial";

/** Minutes after midnight the waking day starts: midnight unless the profile moved it. */
export function dayRollover(data: Pick<ProfileData, "dayRolloverMinutes"> | undefined): number {
  return data?.dayRolloverMinutes ?? 0;
}

export const WEIGHT_UNITS = ["kg", "lbs"] as const;
export type WeightUnit = (typeof WEIGHT_UNITS)[number];

/** Pregnant or breastfeeding: the plan holds weight and never cuts calories. */
export const MATERNITY_STAGES = ["pregnant", "breastfeeding"] as const;
export type MaternityStage = (typeof MATERNITY_STAGES)[number];

/** The stage that applies, if any (females only). */
export function maternityOf(data: { maternity?: MaternityStage; sex?: "male" | "female" } | undefined): MaternityStage | undefined {
  return data?.sex === "female" ? data.maternity : undefined;
}

/** Non-blocking lifestyle-managed borderline conditions. */
export const LIFESTYLE_CONDITIONS = ["pcos", "hypothyroidism", "prediabetes"] as const;
export type LifestyleCondition = (typeof LIFESTYLE_CONDITIONS)[number];

/** Skin concerns that gently bias food choices and show a simple AM/PM routine. */
export const SKIN_CONCERNS = ["acne", "oily", "dry", "dull", "pigmentation", "sensitive"] as const;
export type SkinConcern = (typeof SKIN_CONCERNS)[number];

/** Drops unknown values, removes duplicates, and keeps canonical order. */
export function normalizeSkinConcerns(raw: unknown): SkinConcern[] {
  if (!Array.isArray(raw)) return [];
  const picked = new Set(
    raw.filter((c): c is SkinConcern => (SKIN_CONCERNS as readonly unknown[]).includes(c)),
  );
  return SKIN_CONCERNS.filter((c) => picked.has(c));
}
/** The deepest calorie cut allowed while a lifestyle condition is managed. */
export const LIFESTYLE_MAX_DEFICIT_RATIO = 0.2;
/** Days of data a lifestyle condition needs before calibrating, against 14 otherwise (noisier weight). */
export const LIFESTYLE_CALIBRATION_DAYS = 21;

/** Active lifestyle conditions (`pcos` applies to females only). */
export function activeLifestyleConditions(data: {
  lifestyleConditions?: LifestyleCondition[];
  sex?: "male" | "female";
} | undefined): LifestyleCondition[] {
  const list = data?.lifestyleConditions ?? [];
  return list.filter((c) => c !== "pcos" || data?.sex === "female");
}

export function hasLifestyleConditions(data: {
  lifestyleConditions?: LifestyleCondition[];
  sex?: "male" | "female";
} | undefined): boolean {
  return activeLifestyleConditions(data).length > 0;
}

/**
 * Household vessels whose real size the app learns from the user's gram edits
 *. Spoons and cups are left out: spoons are standard, and a typed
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
 * of that vessel's size.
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
  measurementSystem: MeasurementSystem;
  sex: "male" | "female";
  /** Menopause stage for female users. */
  menopauseStage?: MenopauseStage;
  /** Pregnant or breastfeeding, for female users; read it with `maternityOf`. */
  maternity?: MaternityStage;
  /** Temporary travel override: adapts food/workout kit without erasing home setup or PRs. */
  travel?: TravelSettings;
  /** Couple / household shared kitchen link: strictly kitchen preferences, no private health/cycle data. */
  household?: HouseholdSettings;
  birthDate: number;
  activityLevel: ActivityLevel;
  /**
   * Movement outside exercise: the job or the day's routine. `activityLevel`
   * covers exercise.
   */
  dailyMovement?: DailyMovement;
  resistanceTrainingExperience?: ExperienceLevel;
  /**
   * Push-ups in a row, as a band from fewest (0) to most (3). Harder to
   * overstate than years in a gym; sets `resistanceTrainingExperience`.
   */
  pushups?: 0 | 1 | 2 | 3;
  /** Why the user is doing this, one or more; reminders quote them back. */
  motivations?: Motivation[];
  /** The "big day" motivation's date (start of that month), if they gave one. */
  eventDate?: number;
  dietaryPreference?:
    | "none"
    | "vegetarian"
    | "vegan"
    | "eggetarian"
    | "jain";
  culinaryPreference?:
    | "auto"
    | "indian";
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
   *. Unset, or a day type unset: no limit.
   */
  cookingMinutes?: { weekday?: CookingMinutes; weekend?: CookingMinutes };
  /** Who makes each meal. A meal left out: the user. */
  mealCooks?: Partial<Record<CookedMeal, MealCook>>;
  /**
   * Cook dinner once and eat it again at the next day's lunch. Only
   * with a fridge. Unset: on.
   */
  leftovers?: boolean;
  /** Everyday staples already in the kitchen: preferred by the planner and marked on the shopping list. */
  pantryStaples?: PantryStaple[];
  /** City pricing tier in India: tier1 applies 1.15x metro multiplier; tier2/unset uses 1.0x. */
  cityTier?: CityTier;
  /** Optional local INR price overrides for top-5 staples. */
  staplePrices?: StaplePrices;
  /** Weekend Banking opt-in: trim 150 kcal/d Mon-Fri to bank +750 kcal Saturday dinner buffer. */
  weekendBanking?: boolean;
  /**
   * Minutes after midnight when a new waking day starts (`0` = midnight, `360` = 06:00 AM).
   * Used by night-shift workers so post-midnight meals group into the active waking day.
   */
  dayRolloverMinutes?: number;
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
  /** When they agreed to Ripe using their health details, epoch ms. */
  healthConsentAt?: number;
  /** Weight when the tape was last used. */
  tapeWeight?: number;
  /** Trouser waist size in inches, as the user remembers it, and their weight then. `measured: true` omits the vanity offset. */
  trouser?: { size: number; weight: number; measured?: boolean };
  /** The picture the user said looks most like them, and their weight then. */
  look?: {
    key: "ultra_lean" | "lean" | "fit" | "average" | "obese" | "severely_obese";
    weight: number;
  };
  goal: Goal;
  targetWeight: number;
  /** Body fat percent shaped on the digital twin; unset when maintaining. */
  targetBodyFat?: number;
  /** Which goal body was tapped. */
  goalOption?: "stay" | "slim" | "toned" | "muscular" | "ultra_lean";
  /** Effort picked with the goal; sets how fast the plan goes. Unset is "standard". */
  pace?: "slow" | "standard" | "fast";
  /** Steps of the plan still ahead, current one first; empty once finished. */
  phases?: {
    plan: Exclude<PlanPhase, "maintain">;
    goal: Goal;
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
      plan: Exclude<PlanPhase, "maintain">;
      /** Weight barely moves (a recomp): reached by time, not the scale. */
      steady: boolean;
      isGoal: boolean;
    }[];
  };
  /** A step ended: ask which body looks like theirs now. */
  asksLook?: boolean;
  /** Set once the last step is done; the plan stops changing itself. */
  goalReachedAt?: number;
  /**
   * Set with `goalReachedAt`: the trend weight at the goal. Maintenance keeps
   * within `MAINTAIN_BAND_KG` of it, shown as a range instead of a goal line.
   */
  maintainAroundKg?: number;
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
  /** Gym days a week; "0" is Diet + Steps Only, which hides lifting prompts. */
  weeklyWorkouts?: WeeklyFrequency;
  /** Month-long Ramzan fasting mode (Sehri/Iftar/Taraweeh, evening hydration, reduced workout volume). */
  ramzanMode?: boolean;
  /** The user doesn't eat breakfast: plans of 2 or 3 meals start at lunch. */
  skipBreakfast?: boolean;
  trainingFocus?: TrainingFocus;
  /** What the user can train with, asked when a workout plan is generated. */
  workoutEquipment?: WorkoutEquipment[];
  /** Minutes per workout session, asked with the equipment. Unset: 50. */
  workoutSessionMinutes?: number;
  /** Weekdays the user trains on (0 = Sunday). Unset: any days, `weeklyWorkouts` of them. */
  trainingWeekdays?: number[];
  /** Heaviest dumbbell the user has, in kg. Unset: no limit (a gym rack). */
  maxDumbbellKg?: number;
  /** Orthopedic limitations that hard-exclude contraindicated exercises. */
  injuries?: WorkoutInjury[];
  /** Non-blocking doctor-cleared lifestyle conditions (PCOS, controlled hypothyroidism, prediabetes). */
  lifestyleConditions?: LifestyleCondition[];
  /** Skin concerns: food-first plan nudges and a simple product-type routine. Kept separate from medical conditions. */
  skinConcerns?: SkinConcern[];
  /** Auto-computed daily steps target adjusted by user feasibility feedback (1,000–50,000). */
  stepsTarget?: number;
  /** Auto-computed daily sleep target in hours adjusted by user feasibility feedback (4–12). */
  sleepTargetHours?: number;
  /** Optional primary health-marker outcome focus shown alongside physique goals. */
  healthGoalFocus?: HealthGoalFocus;
};

export type PhysiqueArchetypeKey =
  | "ultra_lean"
  | "lean"
  | "fit"
  | "average"
  | "obese"
  | "severely_obese";

/** Reasons a user can give for starting, asked in onboarding. */
export const DAILY_MOVEMENTS = ["desk", "walking", "on_feet", "manual"] as const;
export type DailyMovement = (typeof DAILY_MOVEMENTS)[number];

export const MOTIVATIONS = ["health", "family", "confidence", "strength", "skin", "event", "prove"] as const;
export type Motivation = (typeof MOTIVATIONS)[number];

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

/** Minutes for one meal the user can pick; no pick means no limit. */
export const COOKING_MINUTES = [15, 30, 45, 60] as const;
export type CookingMinutes = (typeof COOKING_MINUTES)[number];

/** Meals someone else may make; snacks are always the user's (fruit, nuts, chai). */
export const COOKED_MEALS = ["breakfast", "lunch", "dinner"] as const;
export type CookedMeal = (typeof COOKED_MEALS)[number];

/**
 * Who makes a meal: the user, a family member, a hired cook, a
 * hostel mess or office canteen, or a tiffin service.
 */
export const MEAL_COOKS = ["self", "family", "cook", "mess", "tiffin"] as const;
export type MealCook = (typeof MEAL_COOKS)[number];

export const MENOPAUSE_STAGES = ["perimenopause", "menopause"] as const;
export type MenopauseStage = (typeof MENOPAUSE_STAGES)[number];

export const CYCLE_SUB_PHASES = ["menstrual", "follicular", "ovulation", "luteal"] as const;
export type CycleSubPhase = (typeof CYCLE_SUB_PHASES)[number];

/** Food options while travelling: never alters home kitchen settings. */
export const TRAVEL_FOOD_SETUPS = ["dining_out", "kettle_no_stove", "kitchen"] as const;
export type TravelFoodSetup = (typeof TRAVEL_FOOD_SETUPS)[number];

export type TravelSettings = {
  active: boolean;
  foodSetup: TravelFoodSetup;
  kitchenAppliances?: KitchenAppliance[];
  workoutEquipment: WorkoutEquipment[];
  workoutSessionMinutes?: number;
};

/** Partner kitchen profile ONLY: zero weight, safety, or cycle fields. */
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

/** Everyday Indian kitchen staples users can mark as already at home. */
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

/** Indian city pricing tiers: Tier-1 metros (1.15x) vs Tier-2/3 cities (1.0x). */
export const CITY_TIERS = ["tier1", "tier2"] as const;
export type CityTier = (typeof CITY_TIERS)[number];
export const CITY_TIER_MULTIPLIER: Record<CityTier, number> = { tier1: 1.15, tier2: 1 };

/** Top-5 staples whose local INR price users can override. */
export const PRICED_STAPLES = ["milk", "eggs", "paneer", "chicken", "whey"] as const;
export type PricedStaple = (typeof PRICED_STAPLES)[number];
export type StaplePrices = Partial<Record<PricedStaple, number>>;

/** What most Indian homes cook with, preselected before the user says otherwise. */
export const DEFAULT_KITCHEN_APPLIANCES: KitchenAppliance[] = ["gas_stove", "pressure_cooker", "mixer_grinder", "fridge"];

/** Session lengths offered when a workout plan is generated, in minutes. */
export const WORKOUT_SESSION_MINUTES = [20, 30, 45, 60] as const;
export const DEFAULT_WORKOUT_SESSION_MINUTES = 60;

/** Equipment a workout plan can use. Bodyweight is always assumed. */
export const WORKOUT_EQUIPMENT = ["barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "band"] as const;
export type WorkoutEquipment = (typeof WORKOUT_EQUIPMENT)[number];

/** Orthopedic limitations that hard-exclude contraindicated exercises. */
export const WORKOUT_INJURIES = [
  "knee_pain",
  "lower_back_injury",
  "shoulder_impingement",
  "wrist_elbow_pain",
] as const;
export type WorkoutInjury = (typeof WORKOUT_INJURIES)[number];

/** Why a weekly check-in held the plan steady instead of recalibrating. */
export const CHECK_IN_HOLD_REASONS = ["cold_start", "low_weigh_ins", "needs_more_span", "low_log_coverage", "no_recent_weight"] as const;
export type CheckInHoldReason = (typeof CHECK_IN_HOLD_REASONS)[number];

type CheckInSummaryBase = {
  previous_tdee: number;
  new_tdee: number;
  goal_rate_kg: number;
  new_daily_targets: { kcal: number; protein_g: number; carbs_g: number; fat_g: number };
  at_calorie_floor?: boolean;
};

export type WeeklyCheckInSummary =
  | (CheckInSummaryBase & {
      status: "calibrated";
      delta_tdee: number;
      trend_weight_kg: number;
      weekly_rate_kg: number;
    })
  | (CheckInSummaryBase & {
      status: "insufficient_data";
      reason: CheckInHoldReason;
      delta_tdee: 0;
      trend_weight_kg?: number;
      weekly_rate_kg?: number;
    });

/** Optional health-marker outcome focus (does not override calorie/macro physique targets). */
export const HEALTH_GOAL_FOCUSES = [
  "blood_sugar",
  "cholesterol",
  "vitamins",
  "blood_pressure",
  "fatty_liver",
  "pcos",
] as const;
export type HealthGoalFocus = (typeof HEALTH_GOAL_FOCUSES)[number];

/** Provenance of a daily step or sleep value; manual overrides always beat Health Connect sync. */
export type DailyInputSource = "manual" | "health_connect";

/** Daily Fitness OS recovery & activity inputs (primary source: Health Connect / wearable / phone). */
export type DailyInputEntry = {
  /** Local waking-day key "YYYY-MM-DD". */
  day: string;
  steps?: number;
  stepsSource?: DailyInputSource;
  sleepHours?: number;
  sleepSource?: DailyInputSource;
  /** Optional subjective stress rating: 1 (calm) .. 5 (very high). */
  stress?: 1 | 2 | 3 | 4 | 5;
  updatedAt: number;
};

/** One monthly MMKV bucket (`daily_inputs_YYYY-MM`), keyed by "YYYY-MM-DD". */
export type DailyInputMonth = Record<string, DailyInputEntry>;

/** Standard blood & cardiovascular output marker keys. */
export const HEALTH_MARKER_KEYS = [
  "fasting_glucose",
  "hba1c",
  "total_cholesterol",
  "ldl",
  "hdl",
  "triglycerides",
  "vitamin_d",
  "vitamin_b12",
  "ferritin",
  "blood_pressure_systolic",
  "blood_pressure_diastolic",
  "resting_heart_rate",
  "vo2_max",
] as const;
export type HealthMarkerKey = (typeof HEALTH_MARKER_KEYS)[number];

/** One recorded blood, cardiovascular, or cardio-fitness reading. */
export type HealthMarkerEntry = {
  id: string;
  key: HealthMarkerKey;
  value: number;
  unit: string;
  /** Epoch millis when measured/tested. */
  at: number;
  note?: string;
};

/** One time with the tape, cm. Upper & lower waist are optional for backwards compatibility. */
export type TapeEntry = {
  at: number;
  neck: number;
  waist: number;
  hip: number;
  /** Optional upper waist circumference in cm (narrowest point below ribs). */
  upperWaist?: number;
  /** Optional lower waist circumference in cm (around/below navel). */
  lowerWaist?: number;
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
  /** kcal the user added to (or took off) the plan's daily calories by hand. Kept like `macroSplit`. */
  kcalShift?: number;
  /** What the plan alone would set, kept while `targets` holds the user's own numbers. */
  suggestedTargets?: Targets;
  /** The user turned automatic changes off: the plan still learns, `targets` stay. */
  holdsTargets?: boolean;
  /** Tape measurements over time, cm, oldest first. `data` holds the latest. */
  measurements?: TapeEntry[];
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
    nextPlan?: PlanPhase;
    /** A checkpoint was passed: the latest one, of how many. */
    checkpoint?: { number: number; total: number };
    /** Calorie floor was reached, so HomeCheckIn suggests a diet break or step bump. */
    hitCalorieFloor?: boolean;
    /** Canonical deterministic Section 5 summary contract. */
    summary?: WeeklyCheckInSummary;
    /** Optional grounded explanation written by the narrator endpoint. */
    narrative?: string;
  };
  data?: ProfileData;
};

// ---------------------------------------------------------------------------
// Raw FDC nutrient set (per 100g).
// Every field is an optional number of grams/mg/µg/IU depending on the nutrient.
// Only a subset is surfaced by shared/nutrition/getFoodNutrients.ts.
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
  chlorideCl?: number;
  chromiumCr?: number;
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
