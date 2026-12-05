/**
 * The HTTP contract between the app and the server (`/v1/...`).
 *
 * Types only: the server validates requests with zod, the app trusts the
 * server's responses. Change a shape here and both sides fail to compile until
 * they agree.
 */

import type { BarcodeProduct } from "./barcode";
import type { KitchenAppliance, MacroNutrients, MealAlternative, MealItemInput, ProfileData, WorkoutEquipment } from "./domain";
import type { CulinaryPreference, DietaryPreference, DietPlan, DietPlanMeal, WorkoutPlan } from "./plans";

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
  | "ai_unavailable"
  | "upstream_failed"
  | "internal";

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
};

export type PhotoAnalysis = MealAnalysis & {
  /** Server copy of the uploaded photo (see `GET /v1/photos/:id`). */
  photoId: string;
};

export type AnalyzeTextRequest = { description: string };

export type AnalyzeCorrectionRequest = {
  items: { name: string; grams: number }[];
  correction: string;
};

export type AnalyzeLabelRequest = { label: string };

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
};

export type MealPlanResponse = { plan: DietPlan };

/** Alternatives for one meal of a plan, made for the same diet and calories. */
export type MealSwapRequest = Omit<MealPlanRequest, "targetCalories" | "targetMacros" | "mealsPerDay" | "variant" | "mainDiet"> & {
  meal: DietPlanMeal;
  /** Where the meal sits in the day, so breakfast stays breakfast. */
  slotIndex: number;
  mealsPerDay: number;
  /** Foods to leave out: the user's dislikes, plus foods already offered. */
  avoidFoods?: string[];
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

export type MealRecipe = {
  /** Minutes of hands-on preparation and of cooking. */
  prepMinutes: number;
  cookMinutes: number;
  /** Everything to buy or take out, raw, with an amount for this portion ("60 g", "1 tsp", "2 cloves"). */
  ingredients: { name: string; amount: string }[];
  steps: string[];
  /** Short practical tips (make ahead, swaps, tiffin). May be empty. */
  tips: string[];
};

export type MealRecipeResponse = { recipe: MealRecipe };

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
  /** Minutes per session, 20-120. Default 50. */
  sessionMinutes?: number;
  /** 0 is the default plan; regenerate sends the next number for a different one. */
  variant?: number;
};

export type WorkoutPlanResponse = { plan: WorkoutPlan };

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
