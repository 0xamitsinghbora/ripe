import { weightInUnit } from "@/lib/units/conversions";
import type { WeightUnit } from "@/shared/domain";

export const PHOTO_POSES = ["front", "side", "back", "face"] as const;
export type PhotoPose = (typeof PHOTO_POSES)[number];
export const BODY_POSES = ["front", "side", "back"] as const;

export function isPhotoPose(value: string | undefined): value is PhotoPose {
  return value !== undefined && (PHOTO_POSES as readonly string[]).includes(value);
}

/** A progress photo. Kept on this phone only: never uploaded or synced. */
export type ProgressPhoto = {
  id: string;
  takenAt: number;
  pose: PhotoPose;
  /** Local file URI in app storage. */
  uri: string;
  /** Weight that day, when one was logged, for the compare caption. */
  weightKg?: number;
};

/** Days between photos the app suggests: often enough to see change, rare enough to show it. */
export const PHOTO_EVERY_DAYS = 14;
const DAY_MS = 86_400_000;

/** One pose's photos, oldest first. */
export function photosOfPose(photos: readonly ProgressPhoto[], pose: PhotoPose): ProgressPhoto[] {
  return photos.filter((p) => p.pose === pose).sort((a, b) => a.takenAt - b.takenAt);
}

/** Photos split into body (front/side/back) or face/skin. */
export function photosOfGroup(photos: readonly ProgressPhoto[], group: "body" | "face"): ProgressPhoto[] {
  return photos.filter((p) => (group === "face" ? p.pose === "face" : p.pose !== "face"));
}

/**
 * The two photos to show side by side: the first and the latest of a pose,
 * unless the user picked others. Null with fewer than two.
 */
export function comparePair(
  photos: readonly ProgressPhoto[],
  pose: PhotoPose,
  picked: { beforeId?: string; afterId?: string } = {},
): { before: ProgressPhoto; after: ProgressPhoto } | null {
  const list = photosOfPose(photos, pose);
  if (list.length < 2) return null;
  const before = list.find((p) => p.id === picked.beforeId) ?? list[0];
  const after = list.find((p) => p.id === picked.afterId) ?? list[list.length - 1];
  if (before.id === after.id) return null;
  return before.takenAt <= after.takenAt ? { before, after } : { before: after, after: before };
}

/** Caption under a comparison: "6 weeks apart · −3.2 kg". */
export function compareCaption(before: ProgressPhoto, after: ProgressPhoto, unit: WeightUnit): string {
  const days = Math.round((after.takenAt - before.takenAt) / DAY_MS);
  const span =
    days >= 14
      ? `${Math.round(days / 7)} weeks apart`
      : days === 0
        ? "Same day"
        : days === 1
          ? "1 day apart"
          : `${days} days apart`;
  if (before.weightKg === undefined || after.weightKg === undefined) return span;
  const change = weightInUnit(after.weightKg - before.weightKg, unit);
  const changed = change === 0 ? "same weight" : `${change > 0 ? "+" : "−"}${Math.abs(change).toFixed(1)} ${unit}`;
  return `${span} · ${changed}`;
}

/** A weigh-in older than this says nothing about how a new photo looks. */
const PHOTO_WEIGHT_MAX_AGE_DAYS = 3;

/** The weight to keep with a new photo: the latest weigh-in, if it's recent. */
export function weightForPhoto(weighIns: readonly { at: number; kg: number }[], now: number): number | undefined {
  const recent = weighIns.filter((w) => w.at <= now && now - w.at <= PHOTO_WEIGHT_MAX_AGE_DAYS * DAY_MS);
  if (recent.length === 0) return undefined;
  return recent.reduce((a, b) => (b.at > a.at ? b : a)).kg;
}

/** True when a new photo is worth suggesting: none yet, or the last is 2 weeks old. */
export function photoDue(photos: readonly ProgressPhoto[], now: number): boolean {
  if (photos.length === 0) return true;
  const last = Math.max(...photos.map((p) => p.takenAt));
  return now - last >= PHOTO_EVERY_DAYS * DAY_MS;
}
