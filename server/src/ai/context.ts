import { AsyncLocalStorage } from "node:async_hooks";

export type AiRequestContext = {
  endpoint: string;
  userId?: string;
  distinctId?: string;
};

const aiContextStorage = new AsyncLocalStorage<AiRequestContext>();

/** Runs an HTTP request inside an isolated AI telemetry attribution context. */
export function runWithAiContext<T>(initial: AiRequestContext, fn: () => T): T {
  return aiContextStorage.run(initial, fn);
}

/** Returns the active request's AI attribution context, if running inside one. */
export function getAiContext(): AiRequestContext | undefined {
  return aiContextStorage.getStore();
}

/** Attaches authenticated user and logical endpoint onto the active AI context. */
export function setAiContextUser(params: { userId?: string; endpoint?: string }): void {
  const store = aiContextStorage.getStore();
  if (!store) return;
  if (params.userId !== undefined) store.userId = params.userId;
  if (params.endpoint !== undefined) store.endpoint = params.endpoint;
}
