import { Image, type ImageProps } from "expo-image";
import { useState } from "react";
import { photoSource } from "@/lib/api/client";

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
export default function MealImage({ photoUri, photoId, onError, ...props }: Props) {
  const [localFailed, setLocalFailed] = useState(false);

  const source =
    photoUri && !localFailed ? { uri: photoUri } : photoId ? photoSource(photoId) : undefined;
  if (!source) return null;

  return (
    <Image
      {...props}
      source={source}
      cachePolicy="disk"
      onError={(event) => {
        if (source.uri === photoUri) setLocalFailed(true);
        onError?.(event);
      }}
    />
  );
}
