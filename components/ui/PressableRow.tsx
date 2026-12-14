import useColors from "@/lib/ui/useColors";
import { haptic } from "@/lib/ui/haptics";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

type Props = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  /** Haptic fired on press. Defaults to none. */
  feedback?: keyof typeof haptic | "none";
};

/**
 * Press feedback for full-width rows and list items: the background tints
 * while pressed. Rows don't shrink; only buttons, chips and tiles use
 * PressableScale.
 */
export default function PressableRow({ style, feedback = "none", onPress, ...rest }: Props) {
  const { color } = useColors();
  return (
    <Pressable
      {...rest}
      onPress={(e) => {
        if (feedback !== "none") haptic[feedback]();
        onPress?.(e);
      }}
      style={({ pressed }) => [style, pressed && { backgroundColor: color("fill", 0.8) }]}
    />
  );
}
