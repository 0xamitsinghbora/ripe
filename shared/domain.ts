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

/** Full structured nutrient breakdown shown on nutrient screens. */
export type Nutrients = {
  carbs: {
    total: number;
    net: number;
    fiber: number;
    sugar: number;
  };
  fats: {
    total: number;
    saturated: number;
    monounsaturated: number;
    polyunsaturated: number;
    trans: number;
    cholesterol: number;
  };
  protein: {
    total: number;
    leucine: number;
    isoleucine: number;
    valine: number;
    tryptophan: number;
  };
  vitamins: {
    a: number;
    b12: number;
    b9: number;
    c: number;
    d: number;
    e: number;
    k: number;
  };
  minerals: {
    sodium: number;
    potassium: number;
    magnesium: number;
    calcium: number;
    iron: number;
    zinc: number;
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
};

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
  birthDate: number;
  activityLevel: "sedentary" | "lightly_active" | "moderately_active" | "very_active";
  resistanceTrainingExperience?: "none" | "beginner" | "intermediate" | "advanced";
  /**
   * Push-ups in a row, as a band from fewest (0) to most (3). Harder to
   * overstate than years in a gym; sets `resistanceTrainingExperience`.
   */
  pushups?: 0 | 1 | 2 | 3;
  /** Why the user is doing this; reminders quote it back to them. */
  motivation?: Motivation;
  dietaryPreference?:
    | "none"
    | "vegetarian"
    | "veg"
    | "vegan"
    | "eggetarian"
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
  safety?: "none" | "pregnant" | "eating_disorder";
  /** Which goal body was tapped. */
  goalOption?: "stay" | "slim" | "toned" | "muscular" | "ultra_lean";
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
  /** A step ended: ask which body looks like theirs now. */
  asksLook?: boolean;
  /** Set once the last step is done; the plan stops changing itself. */
  goalReachedAt?: number;
  /** When the current step began. */
  phaseStartedAt?: number;
  /** Measured burn over the formula's, for the activity it was measured at. */
  energyFactor?: { value: number; activityLevel: ProfileData["activityLevel"] };
  weightChangeRate: number;
  weeklyWorkouts?: "0-2" | "3-5" | "6+";
  trainingFocus?: "hypertrophy" | "strength" | "fitness";
  /** What the user can train with, asked when a workout plan is generated. */
  workoutEquipment?: WorkoutEquipment[];
};

/** Reasons a user can give for starting, asked in onboarding. */
export const MOTIVATIONS = ["health", "family", "confidence", "strength", "event", "prove"] as const;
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

/** What most Indian homes cook with, preselected before the user says otherwise. */
export const DEFAULT_KITCHEN_APPLIANCES: KitchenAppliance[] = ["gas_stove", "pressure_cooker", "mixer_grinder", "fridge"];

/** Equipment a workout plan can use. Bodyweight is always assumed. */
export type WorkoutEquipment = "barbell" | "dumbbell" | "machine" | "cable" | "bodyweight" | "kettlebell" | "band";

/**
 * Legacy profile fields used by the nutrition computation engine.
 * These are no longer part of onboarding but are derived/defaulted at computation time.
 */
export type NutritionProfileData = {
  measurementSystem: "metric" | "imperial";
  sex: "male" | "female";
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

export type Profile = {
  targets: Targets;
  hasCompletedOnboarding: boolean;
  /** Calorie targets since the plan was made, oldest first. */
  targetHistory?: { at: number; kcal: number }[];
  /** Last time the plan was made or updated itself. */
  planUpdatedAt?: number;
  /** Last time a weigh-in reminder was put off. */
  weighInAskedAt?: number;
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
