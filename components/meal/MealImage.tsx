import { Image, type ImageProps } from "expo-image";
import { memo, useState } from "react";
import { photoSource } from "@/lib/api/client";
import useColors from "@/lib/ui/useColors";

type Props = Omit<ImageProps, "source"> & {
  /** Local file. Only exists on the device that took the photo. */
  photoUri?: string;
  /** Server copy, available on every signed-in device. */
  photoId?: string;
};

/**
 * A meal photo: the local file when this device has it, the server copy
 * otherwise (a meal synced from another phone, or a reinstall).
 */
const MealImage = memo(function MealImage({
  photoUri,
  photoId,
  onError,
  style,
  transition = 200,
  cachePolicy = "disk",
  recyclingKey,
  ...props
}: Props) {
  const { color } = useColors();
  const [failedUri, setFailedUri] = useState<string | null>(null);

  const localFailed = Boolean(photoUri && failedUri === photoUri);
  const source =
    photoUri && !localFailed ? { uri: photoUri } : photoId ? photoSource(photoId) : undefined;
  if (!source) return null;

  return (
    <Image
      transition={transition}
      cachePolicy={cachePolicy}
      recyclingKey={recyclingKey ?? photoUri ?? photoId}
      {...props}
      style={[{ backgroundColor: color("fill") }, style]}
      source={source}
      onError={(event) => {
        if (photoUri && source.uri === photoUri) setFailedUri(photoUri);
        onError?.(event);
      }}
    />
  );
});

export default MealImage;
