import { manipulateImageToJpeg } from "../image/manipulateImage";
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
export default function cropDisplayRegion({
  uri,
  roi = SCALE_ROI,
}: Params): Promise<string> {
  // Minimal compression: JPEG artifacts around thin segments cost accuracy.
  return manipulateImageToJpeg(uri, {
    label: "scale crop",
    compress: 1,
    transform: (baseImage, ctx) => {
      const bounds = roiToPixels(roi, baseImage.width, baseImage.height);
      if (!bounds) return false;
      const targetWidth = Math.min(bounds.width * UPSCALE, MAX_WIDTH);
      const scale = targetWidth / bounds.width;
      ctx.crop(bounds);
      ctx.resize({
        width: Math.round(targetWidth),
        height: Math.round(bounds.height * scale),
      });
    },
  });
}
