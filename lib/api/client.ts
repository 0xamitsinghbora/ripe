import type {
  AnalyzeCorrectionRequest,
  AnalyzePhotoKeyRequest,
  BarcodeResponse,
  BatchPrepRequest,
  BatchPrepResponse,
  BatchPrepTimeline,
  CheckInNarrateRequest,
  CoachAskRequest,
  CoachAskResponse,
  CheckInNarrateResponse,
  MeResponse,
  MealAnalysis,
  MealPlanRequest,
  MealPlanResponse,
  MealRecipe,
  MealRecipeRequest,
  MealRecipeResponse,
  MealSwapRequest,
  MealSwapResponse,
  ParsePlanConstraintsRequest,
  ProductSwapsRequest,
  ProductSwapsResponse,
  ParsePlanConstraintsResponse,
  ParseWorkoutConstraintsRequest,
  ParseWorkoutConstraintsResponse,
  PresignPhotoRequest,
  PresignPhotoResponse,
  RecipeCatalogResponse,
  RecipeCravingRequest,
  RecipeImportUrlRequest,
  RecipeRateRequest,
  RecipeRateResponse,
  FoodRequest,
  FoodReportRequest,
  HealthResponse,
  PersonalContext,
  PhotoAnalysis,
  SyncStatePayload,
  SyncStateResponse,
  VoiceWorkoutParseRequest,
  VoiceWorkoutParseResponse,
  WorkoutPlanRequest,
  WorkoutPlanResponse,
} from "@/shared/api";
import type { BarcodeProduct } from "@/shared/barcode";
import type { DietPlan, DietPlanMeal, WorkoutPlan } from "@/shared/plans";
import { readAuthSession } from "../auth/sessionStore";
import { storage } from "../storage/mmkv";
import { apiConfig } from "./config";
import { ApiRequestError, parseError } from "./errors";
import { timeoutSignal } from "./timeout";

/**
 * Typed calls to the Ripe API. Every function throws `ApiRequestError` on
 * failure (`offline` when the server cannot be reached) and never returns null
 * for "it didn't work", so callers decide what offline means for them.
 */

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  form?: FormData;
  timeoutMs?: number;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const session = readAuthSession(storage);
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }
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

  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

// --- Meals --------------------------------------------------------------------

export function presignPhoto(body: PresignPhotoRequest): Promise<PresignPhotoResponse> {
  return request<PresignPhotoResponse>("/v1/photos/presign", { body });
}

export function analyzePhotoByKey(body: AnalyzePhotoKeyRequest): Promise<PhotoAnalysis> {
  return request<PhotoAnalysis>("/v1/analyze/photo-key", {
    body,
    timeoutMs: apiConfig.uploadTimeoutMs,
  });
}

async function uploadToPresignedUrl(uploadUrl: string, photoUri: string): Promise<void> {
  const localRes = await fetch(photoUri);
  const blob = await localRes.blob();
  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: blob,
  });
  if (!putRes.ok) {
    throw new Error(`Presigned PUT failed (${putRes.status})`);
  }
}

export async function analyzePhoto(
  photoUri: string,
  personal?: PersonalContext,
  locale?: string,
  bytes?: number
): Promise<PhotoAnalysis> {
  if (bytes && bytes > 0) {
    try {
      const presigned = await presignPhoto({ contentType: "image/jpeg", bytes });
      await uploadToPresignedUrl(presigned.uploadUrl, photoUri);
      return await analyzePhotoByKey({ photoId: presigned.photoId, personal, locale });
    } catch (error) {
      // Only fall back to multipart when S3 presigning/upload isn't available;
      // auth/quota/validation errors from the API should surface immediately.
      if (
        error instanceof ApiRequestError &&
        (error.code === "unauthorized" || error.code === "forbidden" || error.code === "rate_limited")
      ) {
        throw error;
      }
    }
  }
  const form = new FormData();
  // React Native's FormData takes a file descriptor object instead of a Blob.
  form.append("photo", { uri: photoUri, type: "image/jpeg", name: "meal.jpg" } as unknown as Blob);
  if (personal) form.append("personal", JSON.stringify(personal));
  if (locale) form.append("locale", locale);
  return request("/v1/analyze/photo", { form, timeoutMs: apiConfig.uploadTimeoutMs });
}

export function analyzeText(description: string, personal?: PersonalContext): Promise<MealAnalysis> {
  return request("/v1/analyze/text", { body: { description, personal } });
}

export function analyzeCorrection(
  items: AnalyzeCorrectionRequest["items"],
  correction: string,
  photoId?: string
): Promise<MealAnalysis> {
  const body: AnalyzeCorrectionRequest = { items, correction, ...(photoId ? { photoId } : {}) };
  return request("/v1/analyze/correct", { body, timeoutMs: apiConfig.uploadTimeoutMs });
}

/** Reports a wrong food entry (Food details > Report a problem). */
export function reportFood(report: FoodReportRequest): Promise<void> {
  return request("/v1/foods/reports", { body: report });
}

/** Server status: the minimum app version still allowed to run. */
export function getHealth(): Promise<HealthResponse> {
  return request("/health");
}

export function analyzeLabel(label: string, personal?: PersonalContext): Promise<MealAnalysis> {
  return request("/v1/analyze/label", { body: { label, personal } });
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

/** Synthesizes repeated weekly meals into a parallel 60-90 min Sunday batch-prep timeline. */
export async function getBatchPrepTimeline(options: BatchPrepRequest): Promise<BatchPrepTimeline> {
  const { timeline } = await request<BatchPrepResponse>("/v1/plans/prep/batch", {
    body: options,
    timeoutMs: apiConfig.planTimeoutMs,
  });
  return timeline;
}

export function narrateCheckIn(body: CheckInNarrateRequest): Promise<CheckInNarrateResponse> {
  return request<CheckInNarrateResponse>("/v1/nutrition/checkin/narrate", { body });
}

/** Better picks than a scanned pack; the model writes them, so allow it the plan timeout. */
export function suggestProductSwaps(body: ProductSwapsRequest): Promise<ProductSwapsResponse> {
  return request<ProductSwapsResponse>("/v1/products/swaps", { body, timeoutMs: apiConfig.planTimeoutMs });
}

/** One answer from the in-app coach; the model writes it, so allow it the plan timeout. */
export async function askCoach(body: CoachAskRequest): Promise<string> {
  const { answer } = await request<CoachAskResponse>("/v1/coach/ask", { body, timeoutMs: apiConfig.planTimeoutMs });
  return answer;
}

export function parsePlanConstraints(body: ParsePlanConstraintsRequest): Promise<ParsePlanConstraintsResponse> {
  return request<ParsePlanConstraintsResponse>("/v1/plans/constraints/parse", { body });
}

export function parseWorkoutConstraints(body: ParseWorkoutConstraintsRequest): Promise<ParseWorkoutConstraintsResponse> {
  return request<ParseWorkoutConstraintsResponse>("/v1/plans/workout/constraints/parse", { body });
}

export function parseVoiceWorkout(body: VoiceWorkoutParseRequest): Promise<VoiceWorkoutParseResponse> {
  return request<VoiceWorkoutParseResponse>("/v1/workout/voice/parse", { body });
}

export function generateCravingRecipe(body: RecipeCravingRequest): Promise<RecipeCatalogResponse> {
  return request<RecipeCatalogResponse>("/v1/recipes/craving", { body, timeoutMs: apiConfig.planTimeoutMs });
}

export function importRecipeUrl(body: RecipeImportUrlRequest): Promise<RecipeCatalogResponse> {
  return request<RecipeCatalogResponse>("/v1/recipes/import-url", { body, timeoutMs: apiConfig.planTimeoutMs });
}

export function rateCatalogRecipe(body: RecipeRateRequest): Promise<RecipeRateResponse> {
  return request<RecipeRateResponse>("/v1/recipes/rate", { body });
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

// --- Account & Sync -----------------------------------------------------------

export function getMe(): Promise<MeResponse> {
  return request<MeResponse>("/v1/me");
}

export function getSyncState(): Promise<SyncStateResponse> {
  return request<SyncStateResponse>("/v1/sync/state");
}

export function putSyncState(body: SyncStatePayload): Promise<SyncStateResponse> {
  return request<SyncStateResponse>("/v1/sync/state", { method: "PUT", body });
}

// --- Photos -------------------------------------------------------------------

/** An image source for a server-stored meal photo (includes Bearer token when signed in). */
export function photoSource(photoId: string): { uri: string; headers?: Record<string, string> } {
  const session = readAuthSession(storage);
  return {
    uri: `${apiConfig.baseUrl}/v1/photos/${photoId}`,
    ...(session?.token ? { headers: { Authorization: `Bearer ${session.token}` } } : {}),
  };
}
