import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";

/** Every character picture is 640 x 1000: transparent, same height and framing, fading out at the shins. */
export const PICTURE_ASPECT = 640 / 1000;

/**
 * A character standing in its box, as tall as fits, straight on the card. The
 * box sets the size and the picture gets it in plain numbers: on Android (seen
 * on a Xiaomi phone) an Image sized by aspectRatio, a percentage or
 * absoluteFill inside these cards drew only a corner of the picture.
 */
export default function FilledImage({ source, style }: { source: ImageSourcePropType; style: StyleProp<ViewStyle> }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const picture = size
    ? { width: size.height * PICTURE_ASPECT, height: size.height, left: (size.width - size.height * PICTURE_ASPECT) / 2 }
    : null;
  return (
    <View
      style={[styles.box, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((prev) => (prev?.width === width && prev.height === height ? prev : { width, height }));
      }}
    >
      {picture ? (
        <Image source={source} style={[styles.picture, picture]} contentFit="contain" cachePolicy="disk" transition={200} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: "hidden" },
  picture: { position: "absolute", top: 0 },
});
