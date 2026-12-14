import { manipulateImageToJpeg } from "./manipulateImage";

const MAX_WIDTH = 1080;

export default function processLibraryImage(uri: string): Promise<string> {
  return manipulateImageToJpeg(uri, {
    label: "library",
    compress: 0.7,
    transform: (baseImage, ctx) => {
      if (baseImage.width > MAX_WIDTH) {
        const targetHeight = Math.round(baseImage.height * (MAX_WIDTH / baseImage.width));
        ctx.resize({ width: MAX_WIDTH, height: targetHeight });
      }
    },
  });
}
