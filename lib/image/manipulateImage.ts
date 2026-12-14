import {
  ImageManipulator,
  type ImageManipulatorContext,
  type ImageRef,
  SaveFormat,
} from "expo-image-manipulator";
import logError from "../utils/logError";

/**
 * Loads `uri`, optionally applies a transform onto an `ImageManipulatorContext`,
 * saves as JPEG, and releases all native image refs. Returns `uri` unchanged if
 * loading/transform fails or `transform` returns `false` (no-op).
 */
export async function manipulateImageToJpeg(
  uri: string,
  options: {
    label: string;
    compress: number;
    transform?: (
      base: ImageRef,
      context: ImageManipulatorContext
    ) => unknown;
  }
): Promise<string> {
  const loaderContext = ImageManipulator.manipulate(uri);
  let baseImage: ImageRef | null = null;
  try {
    baseImage = await loaderContext.renderAsync();
  } catch (error) {
    logError(`Error loading image (${options.label})`, error);
    return uri;
  } finally {
    loaderContext.release();
  }

  let outputImage: ImageRef | null = null;
  try {
    let imageToSave = baseImage;
    if (options.transform) {
      const ctx = ImageManipulator.manipulate(baseImage);
      let shouldRender = true;
      try {
        shouldRender = options.transform(baseImage, ctx) !== false;
        if (shouldRender) {
          outputImage = await ctx.renderAsync();
          imageToSave = outputImage;
        }
      } finally {
        ctx.release();
      }
      if (!shouldRender) return uri;
    }

    const result = await imageToSave.saveAsync({
      format: SaveFormat.JPEG,
      compress: options.compress,
    });
    return result.uri;
  } catch (error) {
    logError(`Error processing image (${options.label})`, error);
    return uri;
  } finally {
    outputImage?.release();
    baseImage.release();
  }
}
