/**
 * MMKV offline queue for links/captions shared to Ripe while offline.
 * Capped at 20 items; oldest evicted when full.
 */

import { readJson, writeJson } from "../storage/mmkv";
import type { ShareIntent, SharePlatform } from "@/shared/share/shareUrl";

export const SHARED_INBOX_KEY = "shared_inbox_queue";
const MAX_ITEMS = 20;

export type SharedInboxItem = {
  id: string;
  intent: ShareIntent;
  platform: SharePlatform;
  url?: string;
  rawText?: string;
  receivedAt: number;
};

export function getSharedInboxItems(): SharedInboxItem[] {
  return readJson<SharedInboxItem[]>(SHARED_INBOX_KEY, []);
}

export function enqueueSharedItem(item: Omit<SharedInboxItem, "id" | "receivedAt">): SharedInboxItem {
  const next: SharedInboxItem = {
    ...item,
    id: `sh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    receivedAt: Date.now(),
  };
  const current = getSharedInboxItems();
  const deduped = item.url
    ? current.filter((c) => !(c.url === item.url && c.intent === item.intent))
    : current;
  const capped = [next, ...deduped].slice(0, MAX_ITEMS);
  writeJson(SHARED_INBOX_KEY, capped);
  return next;
}

export function removeSharedInboxItem(id: string): void {
  const current = getSharedInboxItems();
  writeJson(SHARED_INBOX_KEY, current.filter((c) => c.id !== id));
}
