import { Directory, File, Paths } from "expo-file-system";
import { readJson, useStoredJson, writeJson } from "../../storage/mmkv";
import generateId from "../id";
import type { PhotoPose, ProgressPhoto } from "@/lib/progress/progressPhotos";

/** Not in the cloud sync list on purpose: progress photos never leave the phone. */
export const PROGRESS_PHOTOS_KEY = "progress_photos";

export function getProgressPhotos(): ProgressPhoto[] {
  return readJson<ProgressPhoto[]>(PROGRESS_PHOTOS_KEY, []);
}

/** Every progress photo, updating when one is added or deleted. */
export function useProgressPhotos(): ProgressPhoto[] {
  return useStoredJson<ProgressPhoto[]>(PROGRESS_PHOTOS_KEY, [])[0];
}

/** Copies a captured photo into app storage and records it. */
export function addProgressPhoto(sourceUri: string, pose: PhotoPose, weightKg?: number, now = Date.now()): ProgressPhoto {
  const dir = new Directory(Paths.document, "progress");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const id = generateId();
  const dest = new File(dir, `${id}.jpg`);
  new File(sourceUri).copy(dest);
  const photo: ProgressPhoto = { id, takenAt: now, pose, uri: dest.uri, ...(weightKg !== undefined ? { weightKg } : {}) };
  writeJson(PROGRESS_PHOTOS_KEY, [...getProgressPhotos(), photo]);
  return photo;
}

/** Deletes the record and the file. */
export function deleteProgressPhoto(id: string): void {
  const photos = getProgressPhotos();
  const target = photos.find((p) => p.id === id);
  writeJson(PROGRESS_PHOTOS_KEY, photos.filter((p) => p.id !== id));
  if (!target) return;
  const file = new File(target.uri);
  if (file.exists) file.delete();
}

/** Deletes every progress photo and its file: for a full app reset. */
export function resetProgressPhotos(): void {
  writeJson(PROGRESS_PHOTOS_KEY, []);
  const dir = new Directory(Paths.document, "progress");
  if (dir.exists) dir.delete();
}
