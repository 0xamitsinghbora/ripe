import type {
  AnalyzeCorrectionRequest,
  AuthProvider,
  BarcodeResponse,
  EmailVerifyResponse,
  MealAnalysis,
  MealPlanRequest,
  MealPlanResponse,
  MealRecipe,
  MealRecipeRequest,
  MealRecipeResponse,
  MealSwapRequest,
  MealSwapResponse,
  FeedbackRequest,
  FoodRequest,
  PhotoAnalysis,
  ProviderSignInRequest,
  SignInResponse,
  SubscriptionStatus,
  SyncChange,
  SyncPullResponse,
  SyncPushResponse,
  WorkoutPlanRequest,
  WorkoutPlanResponse,
} from "@/shared/api";
import type { BarcodeProduct } from "@/shared/barcode";
import type { DietPlan, DietPlanMeal, WorkoutPlan } from "@/shared/plans";
import { apiConfig } from "./config";
import { ApiRequestError, parseError } from "./errors";
import { timeoutSignal } from "./timeout";
import { getAccessToken, getRefreshToken, invalidateAccessToken, peekAccessToken } from "./session";

/**
 * Typed calls to the Ripe API. Every function throws `ApiRequestError` on
 * failure (`offline` when the server cannot be reached) and never returns null
 * for "it didn't work", so callers decide what offline means for them.
 */

type RequestOptions = {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  form?: FormData;
  timeoutMs?: number;
  /** Send without signing in (used by email sign-in). */
  anonymous?: boolean;
};

async function request<T>(path: string, options: RequestOptions = {}, isRetry = false): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (!options.anonymous) headers.Authorization = `Bearer ${await getAccessToken()}`;
  let body: string | FormData | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let response: Response;
  const timeout = timeoutSignal(options.timeoutMs ?? apiConfig.timeoutMs);
  try {
    response = await fetch(`${apiConfig.baseUrl}${path}`, {
      method: options.method ?? (body ? "POST" : "GET"),
      headers,
      body,
      signal: timeout.signal,
    });
  } catch (error) {
    throw new ApiRequestError(
      timeout.timedOut() ? "timeout" : "offline",
      error instanceof Error ? error.message : "Network error"
    );
  } finally {
    timeout.clear();
  }

  // The access token can be revoked before it expires: refresh once and retry.
  if (response.status === 401 && !options.anonymous && !isRetry) {
    await invalidateAccessToken();
    return request<T>(path, options, true);
  }
  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

// --- Account ------------------------------------------------------------------

export function startEmailSignIn(email: string): Promise<void> {
  return request("/v1/auth/email/start", { body: { email }, anonymous: true });
}

/** Sends the current session too, so a guest is upgraded rather than replaced. */
export function verifyEmailSignIn(email: string, code: string): Promise<EmailVerifyResponse> {
  return request("/v1/auth/email/verify", { body: { email, code } });
}

/** Apple / Google sign-in with a native ID token. Sends the session, like email. */
export function signInWithProvider(provider: AuthProvider, body: ProviderSignInRequest): Promise<SignInResponse> {
  return request(`/v1/auth/${provider}`, { body });
}

export async function logout(): Promise<void> {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    await request("/v1/auth/logout", { body: { refreshToken }, anonymous: true });
  }
}

export function deleteAccount(): Promise<void> {
  return request("/v1/me", { method: "DELETE" });
}

// --- Sync ---------------------------------------------------------------------

export function pushChanges(changes: SyncChange[]): Promise<SyncPushResponse> {
  return request("/v1/sync/push", { body: { changes } });
}

export function pullChanges(cursor: number, limit = 500): Promise<SyncPullResponse> {
  return request(`/v1/sync/pull?cursor=${cursor}&limit=${limit}`);
}

// --- Meals --------------------------------------------------------------------

export function analyzePhoto(photoUri: string): Promise<PhotoAnalysis> {
  const form = new FormData();
  // React Native's FormData takes a file descriptor object instead of a Blob.
  form.append("photo", { uri: photoUri, type: "image/jpeg", name: "meal.jpg" } as unknown as Blob);
  return request("/v1/analyze/photo", { form, timeoutMs: apiConfig.uploadTimeoutMs });
}

export function analyzeText(description: string): Promise<MealAnalysis> {
  return request("/v1/analyze/text", { body: { description } });
}

export function analyzeCorrection(
  items: AnalyzeCorrectionRequest["items"],
  correction: string
): Promise<MealAnalysis> {
  return request("/v1/analyze/correct", { body: { items, correction } });
}

export function analyzeLabel(label: string): Promise<MealAnalysis> {
  return request("/v1/analyze/label", { body: { label } });
}

export async function lookupBarcode(barcode: string, locale: string): Promise<BarcodeProduct> {
  const { product } = await request<BarcodeResponse>(
    `/v1/foods/barcode/${encodeURIComponent(barcode)}?locale=${encodeURIComponent(locale)}`
  );
  return product;
}

/** Tells the server about a food search couldn't find. */
export function requestFood(food: FoodRequest): Promise<void> {
  return request("/v1/foods/requests", { body: food });
}

export function sendFeedback(feedback: FeedbackRequest): Promise<void> {
  return request("/v1/feedback", { body: feedback });
}

// --- Plans --------------------------------------------------------------------

export async function suggestMealSwaps(options: MealSwapRequest): Promise<DietPlanMeal[]> {
  const { alternatives } = await request<MealSwapResponse>("/v1/plans/meal/swap", { body: options });
  return alternatives;
}

/** How to cook a plan meal; the model writes it, so allow it the plan timeout. */
export async function getMealRecipe(options: MealRecipeRequest): Promise<MealRecipe> {
  const { recipe } = await request<MealRecipeResponse>("/v1/plans/meal/recipe", {
    body: options,
    timeoutMs: apiConfig.planTimeoutMs,
  });
  return recipe;
}

export async function generateMealPlan(options: MealPlanRequest): Promise<DietPlan> {
  const { plan } = await request<MealPlanResponse>("/v1/plans/meal", {
    body: options,
    timeoutMs: apiConfig.planTimeoutMs,
  });
  return plan;
}

export async function generateWorkoutPlan(options: WorkoutPlanRequest): Promise<WorkoutPlan> {
  const { plan } = await request<WorkoutPlanResponse>("/v1/plans/workout", {
    body: options,
    timeoutMs: apiConfig.planTimeoutMs,
  });
  return plan;
}

// --- Subscription -------------------------------------------------------------

export function getSubscription(): Promise<SubscriptionStatus> {
  return request("/v1/subscription");
}

/** Asks the server to re-read RevenueCat, right after a purchase or restore. */
export function refreshSubscription(): Promise<SubscriptionStatus> {
  return request("/v1/subscription/refresh", { method: "POST" });
}

// --- Photos -------------------------------------------------------------------

/** An image source for a server-stored meal photo (expo-image accepts headers). */
export function photoSource(photoId: string): { uri: string; headers?: Record<string, string> } {
  const token = peekAccessToken();
  return {
    uri: `${apiConfig.baseUrl}/v1/photos/${photoId}`,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  };
}
