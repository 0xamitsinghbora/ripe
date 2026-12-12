/**
 * The HTTP contract between the app and the server (`/v1/...`).
 *
 * Types only: the server validates requests with zod, the app trusts the
 * server's responses. Change a shape here and both sides fail to compile until
 * they agree.
 */

import type { BarcodeProduct } from "./barcode";
import type { KitchenAppliance, LearnedUnit, MacroNutrients, MealAlternative, MealItemInput, ProfileData, WeeklyCheckInSummary, WorkoutEquipment, WorkoutInjury } from "./domain";
import type { CulinaryPreference, DietaryPreference, DietPlan, DietPlanMeal, WorkoutPlan } from "./plans";
import type { AdaptationWeek } from "./plans/adaptation";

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
  /** The free allowance is used up: the app shows the paywall. */
  | "payment_required"
  | "invalid_code"
  /** An Apple or Google ID token that failed verification. */
  | "invalid_token"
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
};

// --- Auth --------------------------------------------------------------------

export type AuthTokens = {
  accessToken: string;
  /** Epoch ms when `accessToken` expires. */
  accessTokenExpiresAt: number;
  refreshToken: string;
};

/** Third-party sign-in providers. */
export type AuthProvider = "apple" | "google";

export type AccountInfo = {
  id: string;
  /**
   * The verified email, if any. Can be null for a non-guest too: Apple may
   * withhold it. Use `providers` as well to tell a guest apart.
   */
  email: string | null;
  /**
   * Apple / Google identities linked to the account. Empty for email-only
   * accounts and guests; missing on accounts the app cached before it existed.
   */
  providers?: AuthProvider[];
  createdAt: number;
};

/** A guest has neither an email nor a linked Apple / Google identity. */
export function isGuestAccount(account: AccountInfo | null | undefined): boolean {
  return !account || (!account.email && (account.providers ?? []).length === 0);
}

export type AuthResponse = {
  account: AccountInfo;
  tokens: AuthTokens;
};

export type RefreshRequest = { refreshToken: string };

export type EmailStartRequest = { email: string };

export type EmailVerifyRequest = { email: string; code: string };

/**
 * Sign in with an Apple or Google ID token obtained natively on the device.
 * `nonce` is the raw nonce whose SHA-256 was handed to Apple (Apple only).
 */
export type ProviderSignInRequest = { idToken: string; nonce?: string };

/**
 * What signing in (email, Apple or Google) did:
 * - `linked`: the identity was new, so it was attached to the current guest
 *   account. Everything on the device is kept.
 * - `switched`: the identity belongs to another account (or a new one was
 *   made), which is now active. The device should replace its synced data
 *   with that account's.
 * - `same`: the identity already belongs to the current account.
 */
export type SignInResponse = AuthResponse & {
  mode: "linked" | "switched" | "same";
};

export type EmailVerifyResponse = SignInResponse;

// --- Sync --------------------------------------------------------------------

/** One record write. `data: null` with `deleted: true` is a deletion. */
export type SyncChange = {
  collection: string;
  id: string;
  data: unknown;
  deleted: boolean;
  /** Client clock (epoch ms) of the write. Later writes win. */
  updatedAt: number;
};

export type SyncPushRequest = { changes: SyncChange[] };

export type SyncPushResponse = {
  /** How many changes were stored (older ones lose to newer server copies). */
  applied: number;
};

export type SyncPullResponse = {
  changes: SyncChange[];
  /** Pass back as `cursor` on the next pull. */
  cursor: number;
  hasMore: boolean;
};

// --- Meal analysis -----------------------------------------------------------

/** Result of recognizing or parsing a meal. Items are ready to store. */
export type MealAnalysis = {
  name: string;
  items: MealItemInput[];
  /**
   * Foods recognised but found in no food composition table: left out of
   * `items` rather than guessed. Absent from older servers.
   */
  unmatched?: string[];
  /** Other plausible identifications, best first. */
  alternatives: MealAlternative[];
  /**
   * How sure the model is of a photo's foods, 0-1. Photos only; absent for
   * typed meals and from older servers. Low: the app asks the user to check.
   */
  confidence?: number;
  /** Waterfall resolution tier (1: exact/barcode, 2: hybrid semantic, 3: LLM decomposition) (ISS-097). */
  resolutionTier?: 1 | 2 | 3;
  /** Deterministic prebiotic/probiotic gut-health summary across resolved items (ISS-097). */
  gutHealth?: {
    prebioticScore: number;
    probioticCfuTier: number;
  };
};

export type PhotoAnalysis = MealAnalysis & {
  /** Server copy of the uploaded photo (see `GET /v1/photos/:id`). */
  photoId: string;
};

/** Containers the user saved with their size (ISS-041). */
export const CONTAINER_KINDS = ["katori", "bowl", "glass", "mug"] as const;
export type ContainerKind = (typeof CONTAINER_KINDS)[number];

export type PersonalContainer = {
  /** The user's own words ("steel katori"). */
  name: string;
  kind: ContainerKind;
  ml: number;
};

/**
 * What the app knows about how this user eats, sent with each analysis so
 * the server can use it (ISS-041, ISS-042). Kept on the device; the server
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
   * 25% more), learned from their gram edits (ISS-058). Saved containers win.
   */
  unitScale?: Partial<Record<LearnedUnit, number>>;
};

export type AnalyzeTextRequest = { description: string; personal?: PersonalContext };

export type AnalyzeCorrectionRequest = {
  items: { name: string; grams: number }[];
  correction: string;
  /** The meal's photo (`PhotoAnalysis.photoId`), so a model-read correction can look at it again. */
  photoId?: string;
  personal?: PersonalContext;
};

export type AnalyzeLabelRequest = { label: string; personal?: PersonalContext };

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
  /** Dish/food exposure counts (`N_m`) for UCB exploration (ISS-084). */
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
   * A vrat (fast) day: vegetarian, from vrat foods only (no grains, pulses,
   * onion or garlic). The app asks for it alongside the main plan (ISS-032).
   */
  fast?: "vrat";
  /** 7 (the default): a week, each day different (ISS-065). 1: a single day; a vrat day is always one. */
  days?: 1 | 7;
  /** Calendar month 1-12 for seasonal Indian produce preference (ISS-069). */
  month?: number;
  /** Per-food preference weights in [-1, 1] learned from swaps and logs (ISS-066). */
  foodPreferences?: Record<string, number>;
  /** Layers 3 & 4 UCB exploration, recency/boredom cooldowns & seasonal drops (ISS-084). */
  bandit?: PlanBanditContext;
  /** Opt-in Weekend Banking (-150 kcal Mon-Fri, +750 kcal Saturday) (ISS-080). */
  weekendBanking?: boolean;
  /** Ramzan mode (Sehri, Iftar, optional Post-Taraweeh Snack) (ISS-092). */
  ramzanMode?: boolean;
  /** Gradual adaptation week (1–3) for fibre, prebiotics and meal protein spread; 4 = full targets. */
  adaptationWeek?: AdaptationWeek;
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
  language?: "en" | "hi";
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
  /** The weekday the meal is on (0 = Sunday): weekend meals get the user's weekend minutes (ISS-070). */
  weekday?: number;
};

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
  /** The app's language code ("en", "hi"); the recipe is written in it. */
  language: string;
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
  /** Grounded catalog/database food ID (`ifct_*`, `indb_*`, `fdc_*`) when resolved (ISS-082). */
  foodId?: string;
  scalingType?: RecipeScalingType;
  householdUnit?: string;
  role?: string;
};

export type MealRecipe = {
  /** Optional catalog identifier for craving/imported/rated recipes (ISS-083). */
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
  language?: string;
};

export type RecipeImportUrlRequest = {
  url?: string;
  rawText?: string;
  targetCalories?: number;
  dietaryPreference?: DietaryPreference;
  allergies?: string[];
  appliances?: KitchenAppliance[];
  language?: string;
};

export type RecipeCatalogResponse = {
  recipe: MealRecipe & {
    id: string;
    name: string;
    source: RecipeCatalogSource;
    averageRating: number;
    ratingCount: number;
    estimatedCostInr?: number;
  };
  generatedByModel: boolean;
};

export type RecipeRateRequest = { recipeId: string; rating: number };

export type RecipeRateResponse = {
  recipeId: string;
  averageRating: number;
  ratingCount: number;
  source: RecipeCatalogSource;
};

/** One of the week's cooked meals summarized for parallel Sunday batch-prep (ISS-085). */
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
  language: string;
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
  language?: "en" | "hi";
};

export type CheckInNarrateResponse = {
  narrative: string;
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

export const FEEDBACK_CATEGORIES = ["bug", "idea", "other"] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

/** Feedback from Settings > Send feedback, tagged with the build it came from. */
export type FeedbackRequest = {
  category: FeedbackCategory;
  message: string;
  appVersion?: string;
  /** The OTA update the app is running (expo-updates), or none for the embedded bundle. */
  updateId?: string;
  channel?: string;
  platform?: string;
};

export type WorkoutPlanRequest = {
  fitnessLevel?: "beginner" | "intermediate" | "advanced";
  goal?: "strength" | "hypertrophy" | "fitness" | "fat_loss" | "general";
  daysPerWeek?: number;
  focus?: "hypertrophy" | "strength" | "fitness";
  profile?: ProfileData;
  /** What the user can train with. Default: a full gym. Bodyweight is always assumed. */
  equipment?: WorkoutEquipment[];
  /** Orthopedic limitations to filter out contraindicated exercises (ISS-087). */
  injuries?: WorkoutInjury[];
  /** Minutes per session, 20-120. Default 50. */
  sessionMinutes?: number;
  /** 0 is the default plan; regenerate sends the next number for a different one. */
  variant?: number;
  /** Ramzan volume reduction (20-30% fewer working sets) (ISS-092). */
  ramzanMode?: boolean;
  /** Joint-friendly senior balance/posture/resistance mode without high-impact plyometrics (ISS-092). */
  seniorMode?: boolean;
};

export type WorkoutPlanResponse = { plan: WorkoutPlan };

export type ParseWorkoutConstraintsRequest = {
  note: string;
  currentExercise?: string;
  language?: "en" | "hi";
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

export type VoiceWorkoutSetType = "warmup" | "working" | "dropset" | "failure";

export type VoiceWorkoutSet = {
  set_number: number;
  set_type: VoiceWorkoutSetType;
  weight: number;
  unit: "kg" | "lbs";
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
  preferred_unit: "kg" | "lbs";
  workout_date?: string;
  recent_exercises?: VoiceWorkoutRecentExercise[];
  /** User-learned aliases: lowercased spoken phrase -> canonical exercise name. */
  exercise_aliases?: Record<string, string>;
  language?: "en" | "hi";
};

export type VoiceWorkoutParseResponse = {
  workout_date: string;
  workout_title?: string;
  overall_notes: string | null;
  exercises: VoiceWorkoutExercise[];
  ambiguities: string[];
  generatedByModel: boolean;
};

// --- Subscription ------------------------------------------------------------

/**
 * Pro status as the server sees it (RevenueCat is the source of truth; the
 * server mirrors it so model-backed endpoints can check it).
 */
export type SubscriptionStatus = {
  isPro: boolean;
  /** Epoch ms when Pro ends (or renews). Null when not Pro or it never ends. */
  expiresAt: number | null;
  /** "trial" during the free trial. */
  periodType: "trial" | "intro" | "normal" | null;
  /** False once the user cancelled: Pro still runs until `expiresAt`. */
  willRenew: boolean;
  /** Free photo analyses left today. Null for Pro, or when everything is free (no daily allowance). */
  freePhotosLeft: number | null;
  /** Everything is free for everyone for now (FREE_FOR_ALL): the app shows no paywall or upgrade offer. */
  freeForAll?: boolean;
};
