import { AlphaType, ColorType, Skia } from "@shopify/react-native-skia";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import logError from "@/lib/utils/logError";
import {
  assessImagePixelsQuality,
  type LocalPhotoQualityResult,
} from "./photoQuality";

const THUMB_WIDTH = 128;

/**
 * Downsamples a captured photo to 128 px wide, decodes RGBA pixels via Skia
 * (zero extra dependencies), and runs brightness + blur heuristics before upload.
 * Fails open to `ok` if decoding fails so unusual devices are never blocked.
 */
export async function checkLocalPhotoQuality(uri: string): Promise<LocalPhotoQualityResult> {
  const loader = ImageManipulator.manipulate(uri);
  let rendered = null;
  let skData = null;
  let skImage = null;
  try {
    loader.resize({ width: THUMB_WIDTH });
    rendered = await loader.renderAsync();
    const saved = await rendered.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.7,
      base64: true,
    });
    if (!saved.base64) {
      return { status: "ok", meanLuminance: 128, sharpness: 1000 };
    }
    skData = Skia.Data.fromBase64(saved.base64);
    skImage = Skia.Image.MakeImageFromEncoded(skData);
    if (!skImage) {
      return { status: "ok", meanLuminance: 128, sharpness: 1000 };
    }
    const width = skImage.width();
    const height = skImage.height();
    const pixels = skImage.readPixels(0, 0, {
      width,
      height,
      alphaType: AlphaType.Premul,
      colorType: ColorType.RGBA_8888,
    });
    if (!pixels) {
      return { status: "ok", meanLuminance: 128, sharpness: 1000 };
    }
    return assessImagePixelsQuality(pixels, width, height);
  } catch (error) {
    logError("skin local photo quality check", error);
    return { status: "ok", meanLuminance: 128, sharpness: 1000 };
  } finally {
    skImage?.dispose();
    skData?.dispose();
    rendered?.release();
    loader.release();
  }
}
