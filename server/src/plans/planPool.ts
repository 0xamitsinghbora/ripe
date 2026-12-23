import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import type { MealFeasibilityResult, MealPlanRequest, MealSwapRequest } from "../../../shared/api";
import type { DietPlan, DietPlanMeal } from "../../../shared/plans";
import { ApiError } from "../http";
import { checkMealPlanFeasibility } from "./engine";
import { generateMealPlan, suggestMealSwaps } from "./mealPlan";
import type { PlanWorkerResult, PlanWorkerTask } from "./planWorker";

const MAX_QUEUE = 64;
const POOL_SIZE = Math.max(1, Math.min(4, Math.floor((os.availableParallelism?.() ?? 2) / 2)));

type PendingJob = {
  task: PlanWorkerTask;
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
};

type Slot = {
  worker: Worker;
  busy: boolean;
  current: PendingJob | null;
};

function resolveWorkerScript(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(here, "plans", "planWorker.js"),
    path.join(here, "planWorker.js"),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

const workerScript = resolveWorkerScript();
let nextId = 1;
const slots: Slot[] = [];
const queue: PendingJob[] = [];

function dispatch(): void {
  while (queue.length > 0) {
    const idle = slots.find((s) => !s.busy);
    if (!idle) {
      if (slots.length < POOL_SIZE && workerScript) {
        spawnSlot();
        continue;
      }
      return;
    }
    const job = queue.shift();
    if (!job) return;
    idle.busy = true;
    idle.current = job;
    idle.worker.postMessage(job.task);
  }
}

function spawnSlot(): void {
  if (!workerScript) return;
  const worker = new Worker(workerScript);
  // Keep workers from blocking graceful shutdown when idle.
  worker.unref();
  const slot: Slot = { worker, busy: false, current: null };
  slots.push(slot);

  worker.on("message", (msg: PlanWorkerResult) => {
    const job = slot.current;
    slot.current = null;
    slot.busy = false;
    if (job && job.task.id === msg.id) {
      if (msg.ok) job.resolve(msg.value);
      else job.reject(new Error(msg.error));
    }
    dispatch();
  });

  worker.on("error", (err) => {
    const job = slot.current;
    slot.current = null;
    slot.busy = false;
    const idx = slots.indexOf(slot);
    if (idx !== -1) slots.splice(idx, 1);
    if (job) job.reject(err instanceof Error ? err : new Error(String(err)));
    dispatch();
  });

  worker.on("exit", (code) => {
    const job = slot.current;
    slot.current = null;
    slot.busy = false;
    const idx = slots.indexOf(slot);
    if (idx !== -1) slots.splice(idx, 1);
    if (job) job.reject(new Error(`Plan worker exited with code ${code}`));
    dispatch();
  });
}

function runInWorker<T>(kind: PlanWorkerTask["kind"], payload: PlanWorkerTask["payload"]): Promise<T> {
  if (!workerScript) {
    // Running directly under tsx (tests/dev without compiled dist/plans/planWorker.js).
    if (kind === "meal") return Promise.resolve(generateMealPlan(payload as MealPlanRequest) as T);
    if (kind === "swap") return Promise.resolve(suggestMealSwaps(payload as MealSwapRequest) as T);
    return Promise.resolve(checkMealPlanFeasibility(payload as MealPlanRequest) as T);
  }
  if (queue.length >= MAX_QUEUE) {
    return Promise.reject(new ApiError("rate_limited", "Meal planner is busy. Please try again in a moment."));
  }
  const task = { id: nextId++, kind, payload } as PlanWorkerTask;
  return new Promise<T>((resolve, reject) => {
    queue.push({ task, resolve: resolve as (v: unknown) => void, reject });
    dispatch();
  });
}

export function generateMealPlanAsync(options: MealPlanRequest): Promise<DietPlan> {
  return runInWorker<DietPlan>("meal", options);
}

export function suggestMealSwapsAsync(request: MealSwapRequest): Promise<DietPlanMeal[]> {
  return runInWorker<DietPlanMeal[]>("swap", request);
}

export function checkMealPlanFeasibilityAsync(options: MealPlanRequest): Promise<MealFeasibilityResult> {
  return runInWorker<MealFeasibilityResult>("feasibility", options);
}
