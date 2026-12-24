/**
 * One-shot in-memory handoff between ShareIntakeScreen (Instagram Watcher)
 * and the Recipe/Workout import screens, avoiding large query strings and
 * duplicate API calls.
 */

import type { InstagramWatchResult } from "@/shared/api";

let pending: Extract<InstagramWatchResult, { status: "ok" }> | null = null;

export function stashInstagramWatchResult(
  result: Extract<InstagramWatchResult, { status: "ok" }>,
): void {
  pending = result;
}

export function consumeInstagramWatchResult(
  expectedKind: "recipe" | "workout",
  canonicalUrl?: string,
): Extract<InstagramWatchResult, { status: "ok" }> | null {
  if (!pending) return null;
  if (pending.kind !== expectedKind) return null;
  if (canonicalUrl && pending.canonicalUrl !== canonicalUrl) return null;
  const value = pending;
  pending = null;
  return value;
}

export function clearInstagramWatchHandoff(): void {
  pending = null;
}
