import { File } from "expo-file-system";
import { manipulateImageToJpeg } from "./manipulateImage";

const MAX_UPLOAD_WIDTH = 768;
const UPLOAD_JPEG_QUALITY = 0.72;

/**
 * Compresses a meal photo on-device to <=768px wide JPEG (~80-140 KB)
 * before uploading to S3/R2 or the API server.
 */
export async function compressMealPhoto(uri: string): Promise<{ uri: string; bytes: number }> {
  const compressedUri = await manipulateImageToJpeg(uri, {
    label: "compressMealPhoto",
    compress: UPLOAD_JPEG_QUALITY,
    transform: (base, ctx) => {
      if (base.width > MAX_UPLOAD_WIDTH) {
        ctx.resize({ width: MAX_UPLOAD_WIDTH });
      }
    },
  });

  let bytes = 0;
  try {
    const file = new File(compressedUri);
    bytes = file.size;
  } catch {
    bytes = 0;
  }
  return { uri: compressedUri, bytes };
}
