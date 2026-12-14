import { ScaledSize } from "react-native";
import { manipulateImageToJpeg } from "./manipulateImage";

type Params = {
  uri: string;
  dimensions: ScaledSize;
};

export default function cropImageToAspect({ uri, dimensions }: Params): Promise<string> {
  const targetAspect = dimensions.width / dimensions.height;
  if (!Number.isFinite(targetAspect) || targetAspect <= 0) {
    return Promise.resolve(uri);
  }

  return manipulateImageToJpeg(uri, {
    label: "crop",
    compress: 0.7,
    transform: (baseImage, ctx) => {
      const imageAspect = baseImage.width / baseImage.height;
      if (
        !Number.isFinite(imageAspect) ||
        baseImage.width === 0 ||
        baseImage.height === 0 ||
        Math.abs(imageAspect - targetAspect) < 0.001
      ) {
        return false;
      }

      let cropWidth = baseImage.width;
      let cropHeight = baseImage.height;
      let originX = 0;
      let originY = 0;

      if (imageAspect > targetAspect) {
        cropWidth = Math.max(1, Math.min(Math.round(baseImage.height * targetAspect), baseImage.width));
        originX = Math.max(0, Math.min(Math.round((baseImage.width - cropWidth) / 2), baseImage.width - cropWidth));
      } else {
        cropHeight = Math.max(1, Math.min(Math.round(baseImage.width / targetAspect), baseImage.height));
        originY = Math.max(0, Math.min(Math.round((baseImage.height - cropHeight) / 2), baseImage.height - cropHeight));
      }

      ctx.crop({ originX, originY, width: cropWidth, height: cropHeight });
    },
  });
}
