import { serverConfig } from "./config";
import type {
  ServerFoodResult,
  NutrientData,
  DietPlanRequest,
  DietPlan,
  WorkoutPlanRequest,
  WorkoutPlan,
  HealthContext,
  HealthRecommendation,
} from "./types";

async function request<T>(
  path: string,
  options: RequestInit,
  timeoutMs = serverConfig.timeoutMs
): Promise<T | null> {
  if (!serverConfig.baseUrl) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const headers = new Headers(options.headers);
    headers.set("X-API-Key", serverConfig.apiKey);

    const response = await fetch(`${serverConfig.baseUrl}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    if (!response.ok) {
      console.warn(`[Ripe Server] ${path} returned HTTP ${response.status}, using offline fallback`);
      return null;
    }
    return (await response.json()) as T;
  } catch (error) {
    console.warn(
      `[Ripe Server] Request to ${serverConfig.baseUrl}${path} failed, using offline fallback:`,
      error instanceof Error ? error.message : error
    );
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function post<T>(
  path: string,
  body: unknown,
  timeoutMs?: number
): Promise<T | null> {
  return request<T>(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    timeoutMs
  );
}

export async function identifyFoodFromServer(
  photoUri: string
): Promise<ServerFoodResult | null> {
  const formData = new FormData();
  formData.append("photo", {
    uri: photoUri,
    type: "image/jpeg",
    name: "meal.jpg",
  } as unknown as Blob);

  return request<ServerFoodResult>(
    "/food/identify",
    { method: "POST", body: formData },
    serverConfig.uploadTimeoutMs
  );
}

export async function fetchNutrients(
  query: string
): Promise<NutrientData | null> {
  return post<NutrientData>("/food/nutrients", { query });
}

export async function generateDietPlan(
  params: DietPlanRequest
): Promise<DietPlan | null> {
  return post<DietPlan>("/plans/diet", params, serverConfig.planTimeoutMs);
}

export async function generateWorkoutPlan(
  params: WorkoutPlanRequest
): Promise<WorkoutPlan | null> {
  return post<WorkoutPlan>("/plans/workout", params, serverConfig.planTimeoutMs);
}

export async function getHealthRecommendations(
  params: HealthContext
): Promise<HealthRecommendation[] | null> {
  return post<HealthRecommendation[]>("/health/recommendations", params);
}
