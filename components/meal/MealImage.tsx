import { Image, type ImageProps } from "expo-image";
import { memo, useState } from "react";
import { photoSource } from "@/lib/api/client";
import useColors from "@/lib/ui/useColors";

type Props = Omit<ImageProps, "source"> & {
  /** Local file on this device. */
  photoUri?: string;
  /** Server copy fallback (`GET /v1/photos/:id`). */
  photoId?: string;
};

/**
 * A meal photo: the local file when this device has it, falling back to the
 * server copy (`photoId`) if the local file is missing.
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
  const [failedPhotoId, setFailedPhotoId] = useState<string | null>(null);

  const localFailed = Boolean(photoUri && failedUri === photoUri);
  const remoteFailed = Boolean(photoId && failedPhotoId === photoId);
  const source =
    photoUri && !localFailed
      ? { uri: photoUri }
      : photoId && !remoteFailed
        ? photoSource(photoId)
        : undefined;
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
        else if (photoId) setFailedPhotoId(photoId);
        onError?.(event);
      }}
    />
  );
});

export default MealImage;
