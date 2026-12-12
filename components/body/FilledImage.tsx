import { Image, type ImageProps } from "expo-image";
import { useState } from "react";
import { StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import useColors from "@/lib/ui/useColors";

/**
 * The part of each picture to show, as fractions of its height: from just
 * above the head to just below the feet. The rest is backdrop and plinth,
 * which took ~40% of the card and made the bodies small.
 */
const CROP = { top: 0.065, bottom: 0.895 };
/** Every avatar picture is 1320 x 1376. */
const PICTURE_ASPECT = 1320 / 1376;

/**
 * A picture that fills its box, zoomed to the body. The box sets the size and
 * the picture gets it in plain numbers: on Android (seen on a Xiaomi phone)
 * an Image sized by aspectRatio, a percentage or absoluteFill inside these
 * cards drew only a corner of the backdrop, with no body in it.
 */
export default function FilledImage({ source, style }: { source: ImageSourcePropType; style: StyleProp<ViewStyle> }) {
  const { color } = useColors();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const picture = (() => {
    if (!size) return null;
    const height = size.height / (CROP.bottom - CROP.top);
    const width = height * PICTURE_ASPECT;
    return { width, height, left: (size.width - width) / 2, top: -CROP.top * height };
  })();
  return (
    <View
      style={[styles.box, { backgroundColor: color("fill") }, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((prev) => (prev?.width === width && prev.height === height ? prev : { width, height }));
      }}
    >
      {picture ? (
        <Image
          source={source as ImageProps["source"]}
          style={{ position: "absolute", ...picture }}
          contentFit="cover"
          cachePolicy="disk"
          transition={200}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    overflow: "hidden",
  },
});
