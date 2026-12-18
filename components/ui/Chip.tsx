import type { ReactNode } from "react";
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { continuousCurve, minTouch, radius, space, type PillarKey } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Selected background token: `"text"` (default, monochrome), `"accent"`, or a pillar accent. */
  selectedTone?: "text" | "accent" | PillarKey;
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
  const { color, scheme } = useColors();
  const bg = selected ? color(selectedTone) : color(unselectedTone);
  const fg = !selected
    ? color("text")
    : selectedTone === "text"
      ? color("bg")
      : selectedTone === "accent"
        ? color("onAccent")
        : selectedTone === "sleep"
          ? color("white")
          : scheme === "dark"
            ? color("onAccent")
            : color("onColor");
  const borderColor = selected ? bg : color("border", 0.7);

  return (
    <PressableScale
      onPress={onPress}
      feedback="selection"
      hitSlop={compact ? { top: 6, bottom: 6, left: 4, right: 4 } : undefined}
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
        continuousCurve,
        compact ? styles.compact : styles.regular,
        { backgroundColor: bg, borderColor },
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
