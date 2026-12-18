import { useSyncExternalStore } from "react";
import { trackEvent } from "@/lib/analytics";
import logError from "@/lib/utils/logError";
import { notifyNowIfAway } from "@/lib/notifications/notifications";

/**
 * Plan generation runs in the background: the screen that asks for a plan
 * hands the job here and goes back to its tab, which shows a skeleton while
 * the job is running and an error with a retry if it fails. A job outlives the
 * screen that started it, and a newer job for the same plan makes the older
 * one's result go unused.
 */
export type PlanKind = "meal" | "workout";

/** Shown if the user left the app while the plan was being made. */
const READY_NOTIFICATION = {
  meal: { title: "Your week of meals is ready", body: "Open it to see today's meals and your shopping list.", url: "/app/(tabs)/diet" },
  workout: { title: "Your workout plan is ready", body: "Your first session is waiting.", url: "/app/(tabs)/workout" },
} as const;

type PlanGenerationState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "failed"; errorMessage: string; retry: () => void };

type PlanGenerationResult = "done" | "failed" | "superseded";

type Job<T> = {
  generate: () => Promise<T>;
  /** Called with the result only if no newer job for the plan started meanwhile. */
  save: (result: T) => void;
  errorMessage: string;
};

const IDLE: PlanGenerationState = { status: "idle" };
const RUNNING: PlanGenerationState = { status: "running" };

const states: Record<PlanKind, PlanGenerationState> = { meal: IDLE, workout: IDLE };
const latest: Record<PlanKind, object | null> = { meal: null, workout: null };
const listeners = new Set<() => void>();

function setState(kind: PlanKind, next: PlanGenerationState) {
  states[kind] = next;
  listeners.forEach((l) => {
    l();
  });
}

export function runPlanGeneration<T>(kind: PlanKind, job: Job<T>): Promise<PlanGenerationResult> {
  const token = {};
  latest[kind] = token;
  setState(kind, RUNNING);
  return job.generate().then(
    (result) => {
      if (latest[kind] !== token) return "superseded";
      latest[kind] = null;
      job.save(result);
      setState(kind, IDLE);
      void notifyNowIfAway(READY_NOTIFICATION[kind]);
      return "done";
    },
    (error: unknown) => {
      if (latest[kind] !== token) return "superseded";
      latest[kind] = null;
      logError(`${kind} plan generation failed`, error);
      trackEvent("plan_generation_failed", { kind });
      setState(kind, {
        status: "failed",
        errorMessage: job.errorMessage,
        retry: () => void runPlanGeneration(kind, job),
      });
      return "failed";
    }
  );
}

/** Drops a running job's result (it won't be saved) or clears a failure. */
export function cancelPlanGeneration(kind: PlanKind): void {
  latest[kind] = null;
  setState(kind, IDLE);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePlanGeneration(kind: PlanKind): PlanGenerationState {
  return useSyncExternalStore(subscribe, () => states[kind]);
}
