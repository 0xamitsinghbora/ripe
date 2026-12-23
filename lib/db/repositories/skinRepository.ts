import { createJsonStore } from "@/lib/storage/mmkv";
import type { SkinBudgetTier } from "@/shared/skin/productSpecs";
import type {
  SkinClimate,
  SkinOwnedProduct,
  SkinReactionKind,
  SkinToneBand,
} from "@/shared/skin/skinRoutine";
import { pruneRoutineLogs, type SkinRoutineLogs } from "@/lib/skin/skinTrackerMath";

export type SkinProfileExtras = {
  climate?: SkinClimate;
  toneBand?: SkinToneBand;
  budgetTier?: SkinBudgetTier;
  fragranceFree?: boolean;
};

export type SkinReactionEntry = {
  id: string;
  dateKey: string;
  kind: SkinReactionKind;
  pausedActive: string | null;
  note?: string;
  createdAt: string;
};

export const SKIN_ROUTINE_LOGS_KEY = "skin_routine_logs_v1";
export const SKIN_OWNED_PRODUCTS_KEY = "skin_owned_products_v1";
export const SKIN_REACTIONS_KEY = "skin_reactions_v1";
export const SKIN_PAUSED_ACTIVES_KEY = "skin_paused_actives_v1";
export const SKIN_PROFILE_EXTRAS_KEY = "skin_profile_extras_v1";
export const SKIN_PHOTO_CONSENT_KEY = "skin_photo_consent_v1";

export const EMPTY_ROUTINE_LOGS: SkinRoutineLogs = {};
export const EMPTY_OWNED_PRODUCTS: SkinOwnedProduct[] = [];
export const EMPTY_REACTIONS: SkinReactionEntry[] = [];
export const EMPTY_PAUSED_ACTIVES: string[] = [];
export const EMPTY_PROFILE_EXTRAS: SkinProfileExtras = {};

const MAX_REACTIONS = 50;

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
  const next = [entry, ...reactionsStore.get()].slice(0, MAX_REACTIONS);
  reactionsStore.save(next);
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

const photoConsentStore = createJsonStore<boolean>(SKIN_PHOTO_CONSENT_KEY, false);

export function hasSkinPhotoConsent(): boolean {
  return photoConsentStore.get();
}

export function setSkinPhotoConsent(consented: boolean): void {
  photoConsentStore.save(consented);
}
