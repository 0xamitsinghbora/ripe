import * as ImagePicker from "expo-image-picker";
import { listProgressPhotos, uploadProgressPhoto } from "@/lib/api/client";
import { getWeighIns } from "@/lib/db/repositories/bodyweightRepository";
import {
  addProgressPhoto,
  getProgressPhotos,
  mergeProgressPhotosFromRemote,
  setProgressPhotoRemoteId,
} from "@/lib/db/repositories/progressPhotoRepository";
import logError from "@/lib/utils/logError";
import { weightForPhoto, type PhotoPose, type ProgressPhoto } from "./progressPhotos";

export type CaptureResult =
  | { status: "saved"; photo: ProgressPhoto }
  | { status: "cancelled" }
  | { status: "no_permission" };

async function backupPhotoToCloud(photo: ProgressPhoto): Promise<void> {
  if (photo.remoteId || !photo.uri) return;
  try {
    const uploaded = await uploadProgressPhoto({
      photoUri: photo.uri,
      kind: photo.pose === "face" ? "skin" : "body",
    });
    setProgressPhotoRemoteId(photo.id, uploaded.id);
  } catch (error) {
    logError("backup progress photo", error);
  }
}

/**
 * Automatically backs up any locally stored progress photos that do not yet have
 * a `remoteId`, then restores any body progress photos saved on another device
 * from the persistent `ripe-progress` bucket (no 7-day expiry).
 */
export async function syncPendingProgressPhotos(): Promise<void> {
  const pending = getProgressPhotos().filter((p) => !p.remoteId && Boolean(p.uri));
  for (const photo of pending) {
    await backupPhotoToCloud(photo);
  }
  try {
    const res = await listProgressPhotos("body");
    if (res.photos.length > 0) {
      mergeProgressPhotosFromRemote(res.photos);
    }
  } catch (error) {
    logError("restore remote progress photos", error);
  }
}

/**
 * Takes a progress photo with the phone's camera or picks one from the gallery,
 * saves a local copy immediately with the day's weight, and automatically backs
 * it up to the user's private `ripe-progress` cloud bucket in the background.
 */
export async function captureProgressPhoto(source: "camera" | "library", pose: PhotoPose): Promise<CaptureResult> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { status: "no_permission" };
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: "images", allowsMultipleSelection: false, quality: 0.8 };
  const result =
    source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const uri = result.canceled ? undefined : result.assets.at(0)?.uri;
  if (!uri) return { status: "cancelled" };
  const now = Date.now();
  const photo = addProgressPhoto(uri, pose, weightForPhoto(getWeighIns(), now), now);
  void backupPhotoToCloud(photo);
  return { status: "saved", photo };
}
