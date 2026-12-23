import { parentPort } from "node:worker_threads";
import type { MealPlanRequest, MealSwapRequest } from "../../../shared/api";
import { checkMealPlanFeasibility } from "./engine";
import { generateMealPlan, suggestMealSwaps } from "./mealPlan";

export type PlanWorkerTask =
  | { id: number; kind: "meal"; payload: MealPlanRequest }
  | { id: number; kind: "swap"; payload: MealSwapRequest }
  | { id: number; kind: "feasibility"; payload: MealPlanRequest };

export type PlanWorkerResult =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; error: string };

if (parentPort) {
  const port = parentPort;
  port.on("message", (task: PlanWorkerTask) => {
    try {
      let value: unknown;
      if (task.kind === "meal") {
        value = generateMealPlan(task.payload);
      } else if (task.kind === "swap") {
        value = suggestMealSwaps(task.payload);
      } else {
        value = checkMealPlanFeasibility(task.payload);
      }
      port.postMessage({ id: task.id, ok: true, value } satisfies PlanWorkerResult);
    } catch (err: unknown) {
      port.postMessage({
        id: task.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      } satisfies PlanWorkerResult);
    }
  });
}
