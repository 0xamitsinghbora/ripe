import * as ImagePicker from "expo-image-picker";
import { getWeighIns } from "@/lib/db/repositories/bodyweightRepository";
import { addProgressPhoto } from "@/lib/db/repositories/progressPhotoRepository";
import { weightForPhoto, type PhotoPose, type ProgressPhoto } from "./progressPhotos";

export type CaptureResult =
  | { status: "saved"; photo: ProgressPhoto }
  | { status: "cancelled" }
  | { status: "no_permission" };

/**
 * Takes a progress photo with the phone's camera (which has its own timer and
 * front camera) or picks one from the gallery, then keeps a copy in app storage
 * with the day's weight. Nothing is uploaded.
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
  return { status: "saved", photo: addProgressPhoto(uri, pose, weightForPhoto(getWeighIns(), now), now) };
}
