import { createJsonStore } from "@/lib/storage/mmkv";
import type { SkinBudgetTier } from "@/shared/skin/productSpecs";
import type {
  SkinClimate,
  SkinOwnedProduct,
  SkinToneBand,
} from "@/shared/skin/skinRoutine";
import {
  appendReactionEntry,
  clearPendingDeleteIds,
  enqueuePendingDeleteIds,
  removeLocalTimelineEntry,
  upsertLocalTimelineEntry,
  type SkinLocalTimelineEntry,
  type SkinReactionEntry,
} from "@/lib/db/repositories/skinTimeline";
import { pruneRoutineLogs, type SkinRoutineLogs } from "@/lib/skin/skinTrackerMath";

export type { SkinLocalTimelineEntry, SkinReactionEntry };

export type SkinProfileExtras = {
  climate?: SkinClimate;
  toneBand?: SkinToneBand;
  budgetTier?: SkinBudgetTier;
  fragranceFree?: boolean;
};

export const SKIN_ROUTINE_LOGS_KEY = "skin_routine_logs_v1";
export const SKIN_OWNED_PRODUCTS_KEY = "skin_owned_products_v1";
export const SKIN_REACTIONS_KEY = "skin_reactions_v1";
export const SKIN_PAUSED_ACTIVES_KEY = "skin_paused_actives_v1";
export const SKIN_PROFILE_EXTRAS_KEY = "skin_profile_extras_v1";
export const SKIN_LOCAL_TIMELINE_KEY = "skin_local_timeline_v1";
export const SKIN_PENDING_DELETES_KEY = "skin_pending_deletes_v1";

export const EMPTY_ROUTINE_LOGS: SkinRoutineLogs = {};
export const EMPTY_OWNED_PRODUCTS: SkinOwnedProduct[] = [];
export const EMPTY_REACTIONS: SkinReactionEntry[] = [];
export const EMPTY_PAUSED_ACTIVES: string[] = [];
export const EMPTY_PROFILE_EXTRAS: SkinProfileExtras = {};
export const EMPTY_LOCAL_TIMELINE: SkinLocalTimelineEntry[] = [];
export const EMPTY_PENDING_DELETES: string[] = [];

const routineLogsStore = createJsonStore<SkinRoutineLogs>(SKIN_ROUTINE_LOGS_KEY, EMPTY_ROUTINE_LOGS);
const ownedProductsStore = createJsonStore<SkinOwnedProduct[]>(
  SKIN_OWNED_PRODUCTS_KEY,
  EMPTY_OWNED_PRODUCTS,
);
const reactionsStore = createJsonStore<SkinReactionEntry[]>(SKIN_REACTIONS_KEY, EMPTY_REACTIONS);
const pausedActivesStore = createJsonStore<string[]>(SKIN_PAUSED_ACTIVES_KEY, EMPTY_PAUSED_ACTIVES);
const profileExtrasStore = createJsonStore<SkinProfileExtras>(
  SKIN_PROFILE_EXTRAS_KEY,
  EMPTY_PROFILE_EXTRAS,
);
const localTimelineStore = createJsonStore<SkinLocalTimelineEntry[]>(
  SKIN_LOCAL_TIMELINE_KEY,
  EMPTY_LOCAL_TIMELINE,
);
const pendingDeletesStore = createJsonStore<string[]>(
  SKIN_PENDING_DELETES_KEY,
  EMPTY_PENDING_DELETES,
);

export function getSkinRoutineLogs(): SkinRoutineLogs {
  return routineLogsStore.get();
}

export function saveSkinRoutineLogs(logs: SkinRoutineLogs): void {
  routineLogsStore.save(pruneRoutineLogs(logs));
}

export function getSkinOwnedProducts(): SkinOwnedProduct[] {
  return ownedProductsStore.get();
}

export function saveSkinOwnedProducts(products: SkinOwnedProduct[]): void {
  ownedProductsStore.save(products.slice(0, 20));
}

export function getSkinReactions(): SkinReactionEntry[] {
  return reactionsStore.get();
}

export function appendSkinReaction(entry: SkinReactionEntry): SkinReactionEntry[] {
  const next = appendReactionEntry(reactionsStore.get(), entry);
  reactionsStore.save(next);
  return next;
}

export function getSkinLocalTimeline(): SkinLocalTimelineEntry[] {
  return localTimelineStore.get();
}

export function upsertSkinLocalTimeline(entry: SkinLocalTimelineEntry): SkinLocalTimelineEntry[] {
  const next = upsertLocalTimelineEntry(localTimelineStore.get(), entry);
  localTimelineStore.save(next);
  return next;
}

export function removeSkinLocalTimeline(checkInId: string): SkinLocalTimelineEntry[] {
  const next = removeLocalTimelineEntry(localTimelineStore.get(), checkInId);
  localTimelineStore.save(next);
  return next;
}

export function getSkinPendingDeletes(): string[] {
  return pendingDeletesStore.get();
}

export function queueSkinPendingDeletes(ids: readonly string[]): string[] {
  const next = enqueuePendingDeleteIds(pendingDeletesStore.get(), ids);
  pendingDeletesStore.save(next);
  return next;
}

export function clearSkinPendingDeletes(resolvedIds: readonly string[]): string[] {
  const next = clearPendingDeleteIds(pendingDeletesStore.get(), resolvedIds);
  pendingDeletesStore.save(next);
  return next;
}

export function getSkinPausedActives(): string[] {
  return pausedActivesStore.get();
}

export function saveSkinPausedActives(actives: string[]): void {
  pausedActivesStore.save([...new Set(actives)]);
}

export function getSkinProfileExtras(): SkinProfileExtras {
  return profileExtrasStore.get();
}

export function saveSkinProfileExtras(extras: SkinProfileExtras): void {
  profileExtrasStore.save(extras);
}
