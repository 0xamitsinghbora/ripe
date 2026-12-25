/**
 * The HTTP contract between the app and the server (`/v1/...`).
 *
 * Types only: the server validates requests with zod, the app trusts the
 * server's responses. Change a shape here and both sides fail to compile until
 * they agree.
 */

import type { Family, FamilyMemberStatus, FamilyPrepMeal, FamilyPrepMealGroup } from "./family";
import type { BarcodeProduct } from "./barcode";
import type { CheckInHoldReason, Goal, KitchenAppliance, LearnedUnit, MacroNutrients, MealAlternative, MealItemInput, Profile, ProfileData, SkinConcern, Targets, WeeklyCheckInSummary, WorkoutEquipment, WorkoutInjury, WeightUnit } from "./domain";
import type { CulinaryPreference, DietaryPreference, DietPlan, DietPlanMeal, WorkoutPlan } from "./plans";
import type { AdaptationWeek } from "./plans/adaptation";
import type { ProductSwap } from "./nutrition/productSwaps";
import type { ProductFacts, ProductVerdict, VerdictProfile } from "./nutrition/productVerdict";
import type { ShareIntent, SharePlatform } from "./share/shareUrl";
import type {
  ExtractedWorkout,
  WorkoutAuditProfile,
  WorkoutAuditReport,
  WorkoutAuditVerdict,
} from "./planning/workoutAudit";

export type {
  ShareIntent,
  SharePlatform,
  ExtractedWorkout,
  WorkoutAuditProfile,
  WorkoutAuditReport,
  WorkoutAuditVerdict,
};

// --- Errors ------------------------------------------------------------------

/** Every non-2xx response carries this body. */
export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
  };
};

export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  /** The photo shows no food: not counted against any allowance. */
  | "not_food"
  | "ai_unavailable"
  | "upstream_failed"
  | "internal";

// --- Health ------------------------------------------------------------------

/** `GET /health`. */
export type HealthResponse = {
  status: "ok";
  /** Oldest app version (semver) still allowed to run; null when there's no minimum. */
  minAppVersion: string | null;
  /** True while `EVERYONE_PRO` is enabled on the server before payments go live. */
  everyonePro?: boolean;
};

// --- Meal analysis -----------------------------------------------------------

/** Result of recognizing or parsing a meal. Items are ready to store. */
export type MealAnalysis = {
  name: string;
  items: MealItemInput[];
  /**
   * Foods recognised but found in no food composition table: left out of
   * `items` rather than guessed.
   */
  unmatched?: string[];
  /** Other plausible identifications, best first. */
  alternatives: MealAlternative[];
  /**
   * How sure the model is of a photo's foods, 0-1. Photos only; absent for
   * typed meals. Low: the app asks the user to check.
   */
  confidence?: number;
  /** Waterfall resolution tier (1: exact/barcode, 2: hybrid semantic, 3: LLM decomposition). */
  resolutionTier?: 1 | 2 | 3;
  /** Deterministic prebiotic/probiotic gut-health summary across resolved items. */
  gutHealth?: {
    prebioticScore: number;
    probioticCfuTier: number;
  };
};

export type PhotoAnalysis = MealAnalysis & {
  /** Server copy of the uploaded photo (see `GET /v1/photos/:id`); omitted when `?ephemeral=1`. */
  photoId?: string;
};

/** Containers the user saved with their size. */
export const CONTAINER_KINDS = ["katori", "bowl", "glass", "mug"] as const;
type ContainerKind = (typeof CONTAINER_KINDS)[number];

type PersonalContainer = {
  /** The user's own words ("steel katori"). */
  name: string;
  kind: ContainerKind;
  ml: number;
};

/**
 * What the app knows about how this user eats, sent with each analysis so
 * the server can use it. Kept on the device; the server
 * reads it per request and stores none of it.
 */
export type PersonalContext = {
  containers?: PersonalContainer[];
  /** Dishes the user renamed: lowercased recognized name → the name they chose. */
  renames?: Record<string, string>;
  /** Usual portions: lowercased food name → grams. Used only where the amount was a guess. */
  portions?: Record<string, number>;
  /**
   * The user's vessels against the standard size (1.25 = their katori holds
   * 25% more), learned from their gram edits. Saved containers win.
   */
  unitScale?: Partial<Record<LearnedUnit, number>>;
};

export type AnalyzeCorrectionRequest = {
  items: { name: string; grams: number }[];
  correction: string;
  /** The meal's photo (`PhotoAnalysis.photoId`), so a model-read correction can look at it again. */
  photoId?: string;
  personal?: PersonalContext;
};

// --- Foods -------------------------------------------------------------------

export type BarcodeResponse = {
  product: BarcodeProduct;
};

// --- Plans -------------------------------------------------------------------

/** Locale facts the plan generator prices and flavours the plan with. */
export type PlanLocale = {
  countryCode?: string;
  currencySymbol: string;
  isIndianRegion: boolean;
};

export type PlanBanditContext = {
  /** Dish/food exposure counts (`N_m`) for UCB exploration. */
  ucbCounts?: Record<string, number>;
  totalExposures?: number;
  /** Days since each dish/food was last eaten or planned (0..21) for cross-week recency cooldown. */
  recentDaysAgo?: Record<string, number>;
  /** Pinned Autopilot Staples that bypass cross-week recency penalties. */
  autopilotStaples?: string[];
  /** Dishes/foods in 30-day automatic boredom cooldown after >= 2 swaps/skips. */
  boredomCooldowns?: string[];
  /** Suppressed flavor/texture tags in [-1, 0] learned from repeated swaps/skips. */
  suppressedTags?: Record<string, number>;
  /** Foods featured in the current seasonal drop carousel ("New This Week", +B_new). */
  newThisWeekFoods?: string[];
};

export type MealPlanRequest = {
  locale: PlanLocale;
  dietaryPreference: DietaryPreference;
  culinaryPreference?: CulinaryPreference;
  allergies: string[];
  monthlyBudget: string;
  mealsPerDay?: number;
  targetCalories?: number;
  targetMacros?: MacroNutrients;
  profile?: ProfileData;
  /** 0 is the default plan; regenerate sends the next number for a different one. */
  variant?: number;
  /**
   * Set when this request makes the vegetarian day of a plan: the main plan's
   * diet, so the two days are made from different foods.
   */
  mainDiet?: DietaryPreference;
  /**
   * Foods the user doesn't want ("paneer", "brown rice", or a plan food's full
   * name), matched as whole words. Left out whenever anything else fits.
   */
  avoidFoods?: string[];
  /**
   * A fasting day: vegetarian, from fasting foods only (no grains, pulses,
   * onion or garlic). The app asks for it alongside the main plan.
   */
  fast?: "fasting";
  /** 7 (the default): a week, each day different. 1: a single day; a fasting day is always one. */
  days?: 1 | 7;
  /** Calendar month 1-12 for seasonal Indian produce preference. */
  month?: number;
  /** Per-food preference weights in [-1, 1] learned from swaps and logs. */
  foodPreferences?: Record<string, number>;
  /** Layers 3 & 4 UCB exploration, recency/boredom cooldowns & seasonal drops. */
  bandit?: PlanBanditContext;
  /** Opt-in Weekend Banking (-150 kcal Mon-Fri, +750 kcal Saturday). */
  weekendBanking?: boolean;
  /** Ramzan mode (Sehri, Iftar, optional Post-Taraweeh Snack). */
  ramzanMode?: boolean;
  /**
   * No breakfast: the day starts at lunch. Only with 2 or 3 meals a day and
   * outside Ramzan mode; otherwise ignored. Falls back to the profile's.
   */
  skipBreakfast?: boolean;
  /** Gradual adaptation week (1–3) for fibre, prebiotics and meal protein spread; 4 = full targets. */
  adaptationWeek?: AdaptationWeek;
  /** Optional saved user recipes to score into fitting meal slots (max 30, deterministic). */
  savedRecipes?: SavedRecipeCandidate[];
};

export type SavedRecipeCandidate = {
  id: string;
  name: string;
  mealTypes: ("breakfast" | "lunch" | "dinner" | "snack")[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  cookMinutes?: number;
  dietTags?: string[];
  allergens?: string[];
  costEstimateInr?: number;
  foods: { name: string; grams: number; calories: number; protein: number; carbs: number; fat: number }[];
};

export type MealFeasibilityResult = {
  feasible: boolean;
  targetProteinG: number;
  achievableProteinAtBudgetG: number;
  minimumDailyBudget: number;
  dailyBudget?: number;
  reason?: string;
  suggestedActions: {
    action: "raise_budget" | "lower_protein" | "relax_exclusion";
    value?: number;
  }[];
};

export type ParsePlanConstraintsRequest = {
  note: string;
  isIndianRegion?: boolean;
};

export type ParsePlanConstraintsResponse = {
  avoidFoods: string[];
  meatFreeWeekdays?: number[];
  kitchenAppliances?: KitchenAppliance[];
  summary: string;
  generatedByModel: boolean;
};

export type MealPlanResponse = { plan: DietPlan };

/** Alternatives for one meal of a plan, made for the same diet and calories. */
export type MealSwapRequest = Omit<MealPlanRequest, "targetCalories" | "targetMacros" | "mealsPerDay" | "variant" | "mainDiet" | "days"> & {
  meal: DietPlanMeal;
  /** Where the meal sits in the day, so breakfast stays breakfast. */
  slotIndex: number;
  mealsPerDay: number;
  /** Foods to leave out: the user's dislikes, plus foods already offered. */
  avoidFoods?: string[];
  /**
   * Foods in the day's other meals: a swap won't repeat them, or their main
   * ingredient (no palak paneer offered for lunch when dinner has it).
   */
  dayFoods?: string[];
  /** The weekday the meal is on (0 = Sunday): weekend meals get the user's weekend minutes. */
  weekday?: number;
  /**
   * What the user wants from the swap, from the filter chips: every alternative
   * then has to be quicker, cheaper, higher in protein, or need no cooking.
   */
  preference?: MealSwapPreference;
};

export const MEAL_SWAP_PREFERENCES = ["quicker", "cheaper", "more_protein", "no_cook"] as const;
export type MealSwapPreference = (typeof MEAL_SWAP_PREFERENCES)[number];

export type MealSwapResponse = { alternatives: DietPlanMeal[] };

/** How to cook one planned meal, for the portions the plan gives. */
export type MealRecipeRequest = {
  meal: {
    name: string;
    mealType?: DietPlanMeal["mealType"];
    /** The planned foods; grams are as eaten (cooked, for cooked dishes). */
    foods: { name: string; grams: number }[];
  };
  dietaryPreference: MealPlanRequest["dietaryPreference"];
  allergies: string[];
  /** What the user can cook with; left out: an ordinary Indian home kitchen. */
  appliances?: KitchenAppliance[];
};

export type RecipeScalingType = "linear" | "discrete" | "sublinear";

export type RecipeCatalogSource = "catalog_verified" | "craving_generated" | "imported" | "community_verified";

export type RecipeBatchPrepNotes = {
  storeSeparately: string[];
  fridgeLifeDays: number;
  reheatMethod: string;
};

export type MealRecipeIngredient = {
  name: string;
  amount: string;
  /** Grounded catalog/database food ID (`ifct_*`, `indb_*`, `fdc_*`) when resolved. */
  foodId?: string;
  scalingType?: RecipeScalingType;
  householdUnit?: string;
  role?: string;
};

export type MealRecipe = {
  /** Optional catalog identifier for craving/imported/rated recipes. */
  id?: string;
  name?: string;
  /** Minutes of hands-on preparation and of cooking. */
  prepMinutes: number;
  cookMinutes: number;
  /** Everything to buy or take out, raw, with an amount for this portion ("60 g", "1 tsp", "2 cloves"). */
  ingredients: MealRecipeIngredient[];
  steps: string[];
  /** Short practical tips (make ahead, swaps, tiffin). May be empty. */
  tips: string[];
  batchPrepNotes?: RecipeBatchPrepNotes;
  source?: RecipeCatalogSource;
  nutrition?: { calories: number; macros: MacroNutrients };
  averageRating?: number;
  ratingCount?: number;
};

export type MealRecipeResponse = { recipe: MealRecipe };

export type RecipeCravingRequest = {
  prompt: string;
  mealType?: DietPlanMeal["mealType"];
  targetCalories?: number;
  maxBudgetInr?: number;
  dietaryPreference?: DietaryPreference;
  allergies?: string[];
  appliances?: KitchenAppliance[];
};

export type RecipeExtractionBasis =
  | "json_ld"
  | "page_text"
  | "youtube_video"
  | "youtube_metadata"
  | "instagram_video"
  | "instagram_carousel"
  | "shared_caption"
  | "insufficient_text";

export type RecipeImportUrlRequest = {
  url?: string;
  rawText?: string;
  targetCalories?: number;
  dietaryPreference?: DietaryPreference;
  allergies?: string[];
  appliances?: KitchenAppliance[];
};

export type RecipeCatalogResponse = {
  recipe: MealRecipe & {
    id: string;
    name: string;
    source: RecipeCatalogSource;
    averageRating: number;
    ratingCount: number;
    estimatedCostInr?: number;
    /**
     * Cravings only: the dish as it is usually served (a restaurant plate or a
     * typical home serving), so the user can choose "the real thing" instead.
     */
    usual?: { calories: number; serving: string };
  };
  generatedByModel: boolean;
  status?: "ok" | "needs_input";
  platform?: SharePlatform;
  canonicalUrl?: string;
  sourceBasis?: Exclude<RecipeExtractionBasis, "insufficient_text">;
  fitNote?: string;
  swapTips?: string[];
};

export type RecipeImportNeedsInputResponse = {
  status: "needs_input";
  platform: SharePlatform;
  canonicalUrl?: string;
  sourceBasis: "insufficient_text";
  reason: string;
  suggestedInputs: "caption"[];
};

export type RecipeImportResponse = RecipeCatalogResponse | RecipeImportNeedsInputResponse;

export type RecipeRateRequest = { recipeId: string; rating: number };

export type RecipeRateResponse = {
  recipeId: string;
  averageRating: number;
  ratingCount: number;
  source: RecipeCatalogSource;
};

/** One of the week's cooked meals summarized for parallel Sunday batch-prep. */
export type BatchPrepMealInput = {
  name: string;
  mealType?: DietPlanMeal["mealType"];
  /** How many days this dish appears in the week. */
  days: number;
  foods: { name: string; grams: number }[];
};

export type BatchPrepRequest = {
  meals: BatchPrepMealInput[];
  dietaryPreference: MealPlanRequest["dietaryPreference"];
  appliances?: KitchenAppliance[];
};

export type BatchPrepStep = {
  /** e.g. "0–15 min" */
  windowLabel: string;
  startMinute: number;
  endMinute: number;
  title: string;
  detail: string;
  /** Optional parallel station ("Pressure cooker", "Stove", "Prep counter"). */
  station?: string;
};

export type BatchPrepTimeline = {
  totalMinutes: number;
  summary: string;
  steps: BatchPrepStep[];
  storageTips: string[];
  generatedByModel: boolean;
};

export type BatchPrepResponse = { timeline: BatchPrepTimeline };

export type CheckInNarrateRequest = {
  summary: WeeklyCheckInSummary;
  /** What the text gives weights in; kg when left out. */
  unit?: WeightUnit;
};

export type CheckInNarrateResponse = {
  narrative: string;
  generatedByModel: boolean;
};

/**
 * Swaps for a packaged food. The server works the verdict out again from the
 * facts and profile (the same shared rules), so the model is told the same
 * reasons the screen shows.
 */
export type ProductSwapsRequest = {
  product: ProductFacts;
  profile: VerdictProfile;
};

export type ProductSwapsResponse = {
  swaps: ProductSwap[];
  generatedByModel: boolean;
};

/** What's wrong with a food entry, as the user reports it. */
export const FOOD_REPORT_ISSUES = ["wrong_nutrients", "wrong_name", "wrong_serving", "duplicate", "other"] as const;
export type FoodReportIssue = (typeof FOOD_REPORT_ISSUES)[number];

/** A food entry the user says is wrong (Food details > Report a problem). */
export type FoodReportRequest = {
  food: { source: string; id: string | number; name: string };
  issue: FoodReportIssue;
  note?: string;
};

/** A food the user couldn't find, so the catalog can add it. */
export type FoodRequest = { name: string; note?: string };

export type WorkoutPlanRequest = {
  fitnessLevel?: "beginner" | "intermediate" | "advanced";
  goal?: "strength" | "hypertrophy" | "fitness" | "fat_loss" | "general";
  daysPerWeek?: number;
  focus?: "hypertrophy" | "strength" | "fitness";
  profile?: ProfileData;
  /** What the user can train with. Default: a full gym. Bodyweight is always assumed. */
  equipment?: WorkoutEquipment[];
  /** Orthopedic limitations to filter out contraindicated exercises. */
  injuries?: WorkoutInjury[];
  /** Minutes per session, 20-120. Default 50. */
  sessionMinutes?: number;
  /**
   * Weekdays to train on (0 = Sunday). When set, the plan has one day per
   * weekday and `daysPerWeek` is ignored.
   */
  trainingWeekdays?: number[];
  /** 0 is the default plan; regenerate sends the next number for a different one. */
  variant?: number;
  /** Ramzan volume reduction (20-30% fewer working sets). */
  ramzanMode?: boolean;
  /** Joint-friendly senior balance/posture/resistance mode without high-impact plyometrics. */
  seniorMode?: boolean;
};

export type WorkoutPlanResponse = { plan: WorkoutPlan };

export type ParseWorkoutConstraintsRequest = {
  note: string;
  currentExercise?: string;
};

export type ParseWorkoutConstraintsResponse = {
  injuries: WorkoutInjury[];
  sessionMinutes?: number;
  swapExercise?: string;
  formCues: string[];
  summary: string;
  generatedByModel: boolean;
};

// --- Voice-First Gym Logger --------------------------------------------------

export const VOICE_WORKOUT_SET_TYPES = ["working", "warmup", "dropset", "failure"] as const;
export type VoiceWorkoutSetType = (typeof VOICE_WORKOUT_SET_TYPES)[number];

export type VoiceWorkoutSet = {
  set_number: number;
  set_type: VoiceWorkoutSetType;
  weight: number;
  unit: WeightUnit;
  reps: number;
  rpe: number | null;
  notes: string | null;
};

export type VoiceWorkoutExercise = {
  raw_name: string;
  normalized_name: string;
  /** Matched catalog/library exercise ID when resolved. */
  exercise_id?: string;
  muscle_group?: string;
  equipment?: string;
  sets: VoiceWorkoutSet[];
};

export type VoiceWorkoutRecentExercise = {
  exercise_id?: string;
  name: string;
  last_weight_kg?: number;
  last_reps?: number;
  last_notes?: string;
};

export type VoiceWorkoutParseRequest = {
  transcript: string;
  /** Top N-best STT hypotheses (up to 5) for phonetic recovery by the text LLM. */
  alternatives?: string[];
  preferred_unit: WeightUnit;
  workout_date?: string;
  recent_exercises?: VoiceWorkoutRecentExercise[];
  /** User-learned aliases: lowercased spoken phrase -> canonical exercise name. */
  exercise_aliases?: Record<string, string>;
};

export type VoiceWorkoutParseResponse = {
  workout_date: string;
  workout_title?: string;
  overall_notes: string | null;
  exercises: VoiceWorkoutExercise[];
  ambiguities: string[];
  generatedByModel: boolean;
};

// --- Coach -------------------------------------------------------------------

/** One turn of the coach chat. */
export type CoachMessage = { role: "user" | "coach"; text: string };

/**
 * What the coach knows, written by the app from local data: the server keeps
 * no copy.
 */
export type CoachContext = {
  /** Local time, "HH:mm", and weekday name in English. */
  now: { time: string; weekday: string };
  profile: {
    sex: "male" | "female";
    age?: number;
    heightCm?: number;
    weightKg?: number;
    targetWeightKg?: number;
    goal?: Goal;
    goalBody?: string;
    pace?: "slow" | "standard" | "fast";
    diet?: string;
    cuisine?: string;
    allergies?: string[];
    dislikes?: string[];
    country?: string;
    region?: string;
    activity?: string;
    dailyMovement?: string;
    weeklyWorkouts?: string;
    trainingExperience?: string;
    trainingFocus?: string;
    dietStepsOnly?: boolean;
    workoutEquipment?: string[];
    workoutSessionMinutes?: number;
    injuries?: string[];
    menopauseStage?: string;
    conditions?: string[];
    /** Skin concerns, kept separate from medical conditions. */
    skinConcerns?: SkinConcern[];
    motivations?: string[];
    eventDaysLeft?: number;
    cookingMinutes?: number;
    mealCooks?: Record<string, string>;
    travel?: { active: boolean; foodSetup?: string };
    nudgeTone?: "gentle" | "balanced" | "direct";
    fasting?: boolean;
  };
  targets?: { kcal: number; proteinG: number; carbsG: number; fatG: number; waterMl?: number };
  today: {
    eaten?: { kcal: number; proteinG: number; carbsG: number; fatG: number };
    /** Effective daily target minus eaten (pre-computed so the coach never mis-subtracts). */
    remaining?: { kcal: number; proteinG: number; carbsG: number; fatG: number };
    waterMl?: number;
    /** Names of what was logged today, newest last. */
    logged: string[];
  };
  /** Optional period/cycle state when tracking is enabled for female users. */
  cycle?: {
    day: number;
    lengthDays: number;
    flow?: string;
    symptoms?: string[];
    isWaterDay?: boolean;
  };
  /** Today's planned meals, in order. */
  plan?: { slot: string; name: string; kcal?: number; proteinG?: number; status: "eaten" | "skipped" | "ahead" }[];
  /** Prep to do this evening for the next days' meals. */
  prepTonight?: string[];
};

/** `POST /v1/coach/ask`. */
export type CoachAskRequest = {
  question: string;
  /** The last few turns, oldest first. */
  history: CoachMessage[];
  persona: {
    name: string;
    title: string;
    gender?: "male" | "female";
    role?: string;
    region?: string;
    tone?: "gentle" | "balanced" | "direct";
    specialty?: string;
  };
  context: CoachContext;
};

/**
 * `answer` may mark its one key number or action as **bold**; nothing else.
 * `followUps`: up to 3 short questions the user might ask next, in their voice.
 */
export type CoachAskResponse = { answer: string; followUps?: string[] };

// --- Menu scan ----------------------------------------------------------------

/**
 * `POST /v1/analyze/menu`, Ripe Pro only: multipart with `photo` (a restaurant
 * menu) and `context`, a JSON `MenuScanContext`.
 */
export type MenuScanContext = {
  /** Calories and protein still left today. */
  kcalLeft: number;
  proteinLeft: number;
  diet?: DietaryPreference;
  allergies?: string[];
};

export type MenuScanPick = {
  /** As written on the menu. */
  name: string;
  /** "6 pieces", "1 plate". */
  portion: string;
  /** Restaurant food is always a range. */
  kcalMin: number;
  kcalMax: number;
  proteinG?: number;
  /** "45 g protein", "Pairs well with 1 roti". */
  reason: string;
  /** Where the line is on the photo, [ymin, xmin, ymax, xmax] each 0-1000, when found. */
  box?: [number, number, number, number];
};

export type MenuScanResponse = {
  /** Up to 3, best first. */
  picks: MenuScanPick[];
  /** One more option that fits with a change: "Butter chicken fits too, at about 700 kcal; skip the naan." */
  note?: string;
};

// --- Family -------------------------------------------------------------------

/** `family` is null when the user isn't in one. */
export type FamilyResponse = { family: Family | null };

export type FamilyCreateRequest = { name: string; displayName: string };
export type FamilyJoinRequest = { code: string; displayName: string };

/** The signed-in member's own settings in the family. */
export type FamilyMemberUpdateRequest = {
  displayName?: string;
  isCook?: boolean;
  shareStatus?: boolean;
};

export type FamilyStatusUpdateRequest = { status: FamilyMemberStatus };

/** This member's planned meals for the next days, replacing what was sent before. */
export type FamilyPrepUpdateRequest = { meals: FamilyPrepMeal[] };

export type FamilyPrepResponse = { day: string; meals: FamilyPrepMealGroup[] };

// --- Auth, Entitlements, Cloud Sync & Direct Photo Upload -------------------

export type MeResponse = {
  user: {
    id: string;
    email: string;
    name: string;
    region: string;
    createdAt: string;
  };
  linkedProviders?: string[];
  entitlement: {
    isPaid: boolean;
    plan: string | null;
    source: string | null;
    status: string;
    expiresAt: string | null;
  };
  quota: {
    tier: "paid" | "tier3_free" | "tier1_free";
    used: number;
    limit: number;
    remaining: number;
    window: "daily" | "lifetime";
  };
};

export type SyncStatePayload = {
  profile?: unknown;
  mealLogs?: unknown;
  workoutLogs?: unknown;
  bodyweightLogs?: unknown;
  mealPlan?: unknown;
  workoutPlan?: unknown;
  settings?: unknown;
  dailyInputs?: unknown;
  healthMarkers?: unknown;
};

export type SyncStateResponse = SyncStatePayload & {
  updatedAt: string | null;
};

export type PresignPhotoRequest = {
  contentType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  bytes: number;
};

export type PresignPhotoResponse = {
  photoId: string;
  uploadUrl: string;
  key: string;
  expiresInSeconds: number;
};

export type AnalyzePhotoKeyRequest = {
  photoId: string;
  personal?: PersonalContext;
  locale?: string;
};

export type PhotoHashCheckRequest = {
  sha256?: string;
  dHash?: string;
  personal?: PersonalContext;
  locale?: string;
};

export type PhotoHashCheckResponse =
  | { hit: true; analysis: PhotoAnalysis }
  | { hit: false };

// --- Server-Side Adaptive Engines (Moat Endpoints) ----------------------------

export type WorkoutProgressionSet = {
  weightKg: number;
  reps: number;
  rpe?: number;
  completed?: boolean;
  type?: "normal" | "working" | "warmup" | "dropset" | "failure";
};

export type WorkoutProgressionAction = "increase_weight" | "increase_reps" | "hold" | "trim_load";

export type DoubleProgressionRecommendation = {
  action: WorkoutProgressionAction;
  nextTargetWeightKg: number;
  nextTargetReps: number;
  deltaKg: number;
  reason: string;
};

export type DeloadEvaluation = {
  deloadRecommended: boolean;
  setScale: number;
  loadScale: number;
  sevenDayAvgRpe?: number;
  stagnantPrimaryLifts: number;
  reason?: string;
};

export type WorkoutProgressionRequest = {
  exercises?: {
    key: string;
    compound: boolean;
    primary: string[];
    equipment?: string;
    targetRepRange: string;
    sessions: { dateMs: number; sets: WorkoutProgressionSet[] }[];
  }[];
  unit?: WeightUnit;
  mesocycleWeek?: number;
  nowMs?: number;
  recentSessions?: {
    dateMs: number;
    exercises: {
      exerciseName: string;
      primaryCompound?: boolean;
      sets: WorkoutProgressionSet[];
    }[];
  }[];
};

export type WorkoutProgressionResponse = {
  targets: Record<string, DoubleProgressionRecommendation>;
  deload: DeloadEvaluation;
};

export type ProductCheckRequest = {
  product: ProductFacts;
  profile: VerdictProfile;
  includeAiSwaps?: boolean;
};

export type ProductCheckResponse = {
  verdict: ProductVerdict;
  swaps: ProductSwap[];
  generatedByModel: boolean;
};

export type CheckInRecalibrateMealInput = {
  status: string;
  createdAt: number;
  estimated?: boolean;
  totalMacros?: { calories: number; protein: number };
  totalMicros?: { fiber?: number };
};

export type CheckInRecalibrateRequest = {
  profile: Profile;
  weighIns?: { at: number; kg: number; isWaterDay?: boolean }[];
  meals?: CheckInRecalibrateMealInput[];
  useSyncedLogs?: boolean;
  cycleWaterActive?: boolean;
  now?: number;
  lastLogAt?: number;
};

export type CheckInRecalibrateResponse = {
  calibrationLeft: number;
  /** Non-null while adaptive TDEE calibration is waiting on cold start or dry-day span. */
  adaptiveHold?: { reason: CheckInHoldReason; daysLeft?: number };
  planUpdate?: {
    data: ProfileData;
    targets: Targets;
    notice: NonNullable<Profile["planNotice"]>;
  };
  adaptationUpdate?: {
    targets: Targets;
    week: AdaptationWeek;
  };
  insufficientCheckIn?: WeeklyCheckInSummary;
  askForWeight: boolean;
  wantsTape: boolean;
  trendWeight?: number;
  burn?: {
    kcal: number;
    isMeasured: boolean;
  };
};

export type BodyRecalibrateRequest = {
  mode: "look" | "tape";
  profile: Profile;
  data: ProfileData;
  now?: number;
};

export type BodyRecalibrateResponse = {
  data: ProfileData;
  targets: Targets;
  notice?: Profile["planNotice"];
};

// --- Pricing, Billing & Storefront Config -----------------------------------

export type BillingConfigResponse = {
  offering: import("./pricing/catalog").PaywallOffering;
  providers: {
    revenuecat: boolean;
    stripe: boolean;
    razorpay: boolean;
  };
  entitlement: MeResponse["entitlement"] | null;
  quota: MeResponse["quota"] | null;
};

export type CreateCheckoutRequest = {
  skuId: import("./pricing/catalog").SkuId;
  countryCode?: string;
  provider?: "stripe" | "razorpay";
  successUrl?: string;
  cancelUrl?: string;
};

export type CreateCheckoutResponse = {
  provider: "stripe" | "razorpay";
  checkoutUrl: string;
  sessionId: string;
  expiresAt?: string;
};

export type SyncEntitlementRequest = {
  source?: "revenuecat" | "stripe" | "razorpay";
  productId?: string;
};

export type SyncEntitlementResponse = {
  entitlement: MeResponse["entitlement"];
  quota: MeResponse["quota"];
  syncedFrom: "revenuecat_api" | "database";
};

export type UpdateRegionRequest = {
  region: string;
};

export type UpdateRegionResponse = {
  region: string;
  quota: MeResponse["quota"];
};

export type AuthProvidersResponse = {
  emailOtp: boolean;
  apple: boolean;
  google: boolean;
  appleNativeBundleId?: string;
};

export type OAuthExchangeRequest = {
  code: string;
};

export type OAuthExchangeResponse = {
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    region: string;
  };
};

export type DeleteAccountResponse = {
  deleted: true;
};

export type RevokeOtherSessionsResponse = {
  revokedCount: number;
};

// --- Skin Sense (Phase 2) -----------------------------------------------------

export type SkinPhotoZone = "full_face" | "cheeks" | "forehead" | "chin" | "other";

export type SkinPhotoQuality = "ok" | "dark" | "blurry" | "no_face" | "occluded";

export type SkinObservationBand = "none" | "mild" | "moderate" | "noticeable";

export type SkinObservations = {
  oiliness: SkinObservationBand;
  dryness: SkinObservationBand;
  visibleBreakouts: SkinObservationBand;
  redness: SkinObservationBand;
  unevenTone: SkinObservationBand;
};

export type SkinPhotoAnalysisResponse = {
  checkInId: string | null;
  progressPhotoId: string | null;
  photoQuality: SkinPhotoQuality;
  qualityHint?: string;
  observations: SkinObservations | null;
  suggestedConcerns: import("./domain").SkinConcern[];
  summary: string;
  redFlags: string[];
  escalateToDerm: boolean;
  /** Model confidence in the visual observation, 0-1. */
  confidence?: number;
  disclaimer: string;
};

export type SkinCheckInSummary = {
  id: string;
  zone: SkinPhotoZone;
  progressPhotoId: string | null;
  observations: SkinObservations;
  suggestedConcerns: import("./domain").SkinConcern[];
  redFlags: string[];
  escalateToDerm: boolean;
  summary: string;
  createdAt: string;
};

export type SkinCheckInsResponse = {
  checkIns: SkinCheckInSummary[];
};

export type ProgressPhotoKind = "skin" | "body";

export type ProgressPhotoSummary = {
  id: string;
  kind: ProgressPhotoKind;
  contentType: string;
  bytes: number;
  createdAt: string;
};

export type ProgressPhotosListResponse = {
  photos: ProgressPhotoSummary[];
};

export type { SkinIngredientAnalysisResponse } from "./skin/ingredients";

// --- Shared Workout Import & Debunk -------------------------------------------

export type WorkoutImportRequest = {
  url?: string;
  rawText?: string;
  profileContext?: WorkoutAuditProfile;
};

export type WorkoutImportResponse =
  | {
      status: "ok";
      platform: SharePlatform;
      canonicalUrl?: string;
      sourceBasis: Exclude<RecipeExtractionBasis, "json_ld" | "insufficient_text">;
      workout: ExtractedWorkout;
      audit: WorkoutAuditReport;
      generatedByModel: boolean;
    }
  | {
      status: "needs_input";
      platform: SharePlatform;
      canonicalUrl?: string;
      sourceBasis: "insufficient_text";
      reason: string;
      suggestedInputs: "caption"[];
    };

// --- Instagram Reel / Post Watcher --------------------------------------------

export type InstagramWatchSourceBasis =
  | "instagram_video"
  | "instagram_carousel"
  | "shared_caption";

export type InstagramWatchLookupRequest = {
  url: string;
  caption?: string;
};

export type InstagramWatchResult =
  | {
      status: "ok";
      kind: "recipe";
      platform: "instagram";
      canonicalUrl: string;
      canonicalId: string;
      sourceBasis: InstagramWatchSourceBasis;
      recipe: RecipeCatalogResponse["recipe"];
      cacheHit: boolean;
      generatedByModel: boolean;
    }
  | {
      status: "ok";
      kind: "workout";
      platform: "instagram";
      canonicalUrl: string;
      canonicalId: string;
      sourceBasis: InstagramWatchSourceBasis;
      workout: ExtractedWorkout;
      cacheHit: boolean;
      generatedByModel: boolean;
    }
  | {
      status: "neither";
      platform: "instagram";
      canonicalUrl: string;
      canonicalId: string;
      reason: string;
      cacheHit: boolean;
    };

export type InstagramWatchLookupResponse =
  | InstagramWatchResult
  | {
      status: "miss";
      platform: "instagram";
      canonicalUrl: string;
      canonicalId: string;
      /** Client should run on-device incognito WebView extraction and POST /analyze. */
      needsClientMedia: boolean;
      /** Optional caption recovered from public embed without blocking. */
      publicCaption?: string;
      /** Optional verified Meta CDN media resolved server-side (lets client skip WebView). */
      directMedia?: {
        kind: "video" | "images";
        videoUrl?: string;
        imageUrls: string[];
        caption?: string;
      };
    }
  | {
      status: "needs_input";
      platform: "instagram";
      canonicalUrl: string;
      canonicalId: string;
      reason: string;
    };

export type InstagramWatchAnalyzeResponse =
  | InstagramWatchResult
  | {
      status: "needs_input";
      platform: "instagram";
      canonicalUrl: string;
      canonicalId: string;
      reason: string;
    };

export type {
  McpInboxAckRequest,
  McpInboxAckResponse,
  McpInboxItem,
  McpInboxResponse,
} from "./mcp";
