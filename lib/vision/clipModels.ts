import { ImageEmbeddingsModule } from "react-native-executorch";

/**
 * Bundled CLIP image encoder (int8 quantized, ~65 MB APK asset).
 *
 * Loaded from the APK — no download, no network, works from first launch.
 * The text encoder is no longer needed at runtime: catalog embeddings are
 * pre-computed at build time by `npm run vision:build`.
 */

// Static require so Metro bundles the .pte file as an asset.
// The actual model file is placed here by `npm run vision:build` or manually
// downloaded from the ExecuTorch CDN. The .pte extension is registered as an
// asset type in metro.config.js.
/* eslint-disable @typescript-eslint/no-require-imports */
const IMAGE_MODEL_ASSET = require("../../assets/vision/clip-image-int8.pte") as number;
/* eslint-enable @typescript-eslint/no-require-imports */

let imageEncoder: Promise<ImageEmbeddingsModule> | null = null;

type ProgressCallback = (progress: number) => void;

export function getImageEncoder(
  onProgress?: ProgressCallback
): Promise<ImageEmbeddingsModule> {
  imageEncoder ??= ImageEmbeddingsModule.fromCustomModel(
    IMAGE_MODEL_ASSET,
    onProgress
  ).catch((error: unknown) => {
    imageEncoder = null;
    throw error;
  });
  return imageEncoder;
}
