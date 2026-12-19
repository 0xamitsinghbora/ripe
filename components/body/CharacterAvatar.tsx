import { Image } from "expo-image";
import { StyleSheet, View, type ImageSourcePropType } from "react-native";
import { radius } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import { PICTURE_ASPECT } from "./FilledImage";

type Props = {
  /** From `getTwinAsset` or `getAvatar` in `lib/body/avatars`. */
  source: ImageSourcePropType;
  size?: number;
};

/** The user's character as a round head shot. */
export default function CharacterAvatar({ source, size = 56 }: Props) {
  const { tint } = useColorFamily("train");
  const height = size * 5.2;
  const width = height * PICTURE_ASPECT;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Your character"
      style={[styles.circle, { width: size, height: size, backgroundColor: tint }]}
    >
      <Image
        source={source}
        contentFit="contain"
        cachePolicy="disk"
        style={[styles.picture, { width, height, left: (size - width) / 2, top: -size * 0.16 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { borderRadius: radius.full, overflow: "hidden", flexShrink: 0 },
  picture: { position: "absolute" },
});
