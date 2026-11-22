import { ImageManipulator, ImageRef, SaveFormat } from "expo-image-manipulator";

import logError from "../utils/logError";
import { roiToPixels, SCALE_ROI, type Roi } from "./roi";

/**
 * Upscale factor applied to the cropped display.
 *
 * The ROI is a thin strip, and CRNN-style recognizers work from a fixed input
 * height. Feeding them an already-enlarged crop preserves the segment gaps that
 * distinguish a 6 from an 8 instead of letting the downscale smear them.
 */
const UPSCALE = 3;

/** Cap on the upscaled width so we don't hand the recognizer a huge bitmap. */
const MAX_WIDTH = 1600;

type Params = {
  uri: string;
  roi?: Roi;
};

/**
 * Crops a captured frame down to the scale display and enlarges it.
 *
 * Returns the original URI unchanged if anything goes wrong, so a failed crop
 * degrades to a full-frame read rather than breaking the capture loop.
 */
export default async function cropDisplayRegion({
  uri,
  roi = SCALE_ROI,
}: Params): Promise<string> {
  const loaderContext = ImageManipulator.manipulate(uri);
  let baseImage: ImageRef | null = null;

  try {
    baseImage = await loaderContext.renderAsync();
  } catch (error) {
    logError("Error loading frame for scale crop", error);
    return uri;
  } finally {
    loaderContext.release();
  }

  let croppedImage: ImageRef | null = null;

  try {
    const bounds = roiToPixels(roi, baseImage.width, baseImage.height);
    if (!bounds) return uri;

    const targetWidth = Math.min(bounds.width * UPSCALE, MAX_WIDTH);
    const scale = targetWidth / bounds.width;

    const cropContext = ImageManipulator.manipulate(baseImage);
    try {
      cropContext.crop(bounds);
      cropContext.resize({
        width: Math.round(targetWidth),
        height: Math.round(bounds.height * scale),
      });
      croppedImage = await cropContext.renderAsync();
    } finally {
      cropContext.release();
    }

    // Minimal compression: JPEG artifacts around thin segments cost accuracy.
    const result = await croppedImage.saveAsync({
      format: SaveFormat.JPEG,
      compress: 1,
    });

    return result.uri;
  } catch (error) {
    logError("Error cropping scale display", error);
    return uri;
  } finally {
    croppedImage?.release();
    baseImage.release();
  }
}
