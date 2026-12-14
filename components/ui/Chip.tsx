import type { ReactNode } from "react";
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Selected background token: `"text"` (default, monochrome) or `"accent"`. */
  selectedTone?: "text" | "accent";
  /** Unselected background token: `"fill"` (default, stronger contrast) or `"surface"`. */
  unselectedTone?: "fill" | "surface";
  weight?: "400" | "600" | "700";
  compact?: boolean;
  icon?: ReactNode;
  accessibilityRole?: "checkbox" | "button" | "radio";
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export default function Chip({
  label,
  selected = false,
  onPress,
  selectedTone = "text",
  unselectedTone = "fill",
  weight = "600",
  compact = false,
  icon,
  accessibilityRole = "checkbox",
  accessibilityLabel,
  style,
  textStyle,
}: Props) {
  const { color } = useColors();
  const bg = selected ? color(selectedTone) : color(unselectedTone);
  const fg = selected ? color(selectedTone === "accent" ? "onAccent" : "bg") : color("text");

  return (
    <PressableScale
      onPress={onPress}
      feedback="selection"
      accessibilityRole={accessibilityRole}
      accessibilityState={
        accessibilityRole === "button"
          ? undefined
          : accessibilityRole === "radio"
            ? { selected }
            : { checked: selected }
      }
      accessibilityLabel={accessibilityLabel ?? label}
      style={[
        styles.chip,
        compact ? styles.compact : styles.regular,
        { backgroundColor: bg, borderColor: bg },
        style,
      ]}
    >
      {icon}
      <Text variant="subhead" weight={weight} style={[{ color: fg }, textStyle]}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: radius.full,
  },
  regular: {
    minHeight: minTouch,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  compact: {
    minHeight: 32,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
