/**
 * The HTTP contract between the app and the server (`/v1/...`).
 *
 * Types only: the server validates requests with zod, the app trusts the
 * server's responses. Change a shape here and both sides fail to compile until
 * they agree.
 */

import type { BarcodeProduct } from "./barcode";
import type { MacroNutrients, MealAlternative, MealItemInput, ProfileData } from "./domain";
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

export type AccountInfo = {
  id: string;
  /** Null while the account is a guest. */
  email: string | null;
  createdAt: number;
};

export type AuthResponse = {
  account: AccountInfo;
  tokens: AuthTokens;
};

export type RefreshRequest = { refreshToken: string };

export type EmailStartRequest = { email: string };

export type EmailVerifyRequest = { email: string; code: string };

/**
 * What signing in with an email did:
 * - `linked`: the email was new, so it was attached to the current guest
 *   account. Everything on the device is kept.
 * - `switched`: the email belongs to another account, which is now active.
 *   The device should replace its synced data with that account's.
 * - `same`: the email already belongs to the current account.
 */
export type EmailVerifyResponse = AuthResponse & {
  mode: "linked" | "switched" | "same";
};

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
};

export type MealPlanResponse = { plan: DietPlan };

/** Alternatives for one meal of a plan, made for the same diet and calories. */
export type MealSwapRequest = Omit<MealPlanRequest, "targetCalories" | "targetMacros" | "mealsPerDay"> & {
  meal: DietPlanMeal;
  /** Where the meal sits in the day, so breakfast stays breakfast. */
  slotIndex: number;
  mealsPerDay: number;
  /** Names of foods to leave out (already offered, or the meal itself). */
  avoidFoods?: string[];
};

export type MealSwapResponse = { alternatives: DietPlanMeal[] };

/** A food the user couldn't find, so the catalog can add it. */
export type FoodRequest = { name: string; note?: string };

export type WorkoutPlanRequest = {
  fitnessLevel?: "beginner" | "intermediate" | "advanced";
  goal?: "strength" | "hypertrophy" | "fitness" | "fat_loss" | "general";
  daysPerWeek?: number;
  focus?: "hypertrophy" | "strength" | "fitness";
  profile?: ProfileData;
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
  /** Free photo analyses left today. Null for Pro (no daily allowance). */
  freePhotosLeft: number | null;
};
