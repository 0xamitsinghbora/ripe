import type { ReactNode } from "react";
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { continuousCurve, minTouch, radius, shadowFor, space, type PillarKey } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** No longer has an effect: a selected chip is always ink. Kept so callers compile. */
  selectedTone?: "text" | "accent" | PillarKey;
  /** No longer has an effect: an idle chip is always a small card. Kept so callers compile. */
  unselectedTone?: "fill" | "surface";
  weight?: "400" | "600" | "700";
  compact?: boolean;
  icon?: ReactNode;
  /** Quiet text after the label ("120 g"). */
  meta?: string;
  accessibilityRole?: "checkbox" | "button" | "radio";
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

const HEIGHT = 36;
const COMPACT_HEIGHT = 32;

export default function Chip({
  label,
  selected = false,
  onPress,
  selectedTone: _selectedTone,
  unselectedTone: _unselectedTone,
  weight = "600",
  compact = false,
  icon,
  meta,
  accessibilityRole = "checkbox",
  accessibilityLabel,
  style,
  textStyle,
}: Props) {
  const { color, scheme } = useColors();
  const slop = (minTouch - (compact ? COMPACT_HEIGHT : HEIGHT)) / 2;
  const fg = selected ? color("onAccent") : color("text");

  return (
    <PressableScale
      onPress={onPress}
      feedback="selection"
      hitSlop={{ top: slop, bottom: slop, left: space.xs, right: space.xs }}
      accessibilityRole={accessibilityRole}
      accessibilityState={
        accessibilityRole === "button"
          ? undefined
          : accessibilityRole === "radio"
            ? { selected }
            : { checked: selected }
      }
      accessibilityLabel={accessibilityLabel ?? (meta ? `${label}, ${meta}` : label)}
      style={[
        styles.chip,
        continuousCurve,
        compact ? styles.compact : styles.regular,
        selected
          ? { backgroundColor: color("accent") }
          : { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) },
        style,
      ]}
    >
      {icon}
      <Text variant="subhead" weight={weight} style={[{ color: fg }, textStyle]}>
        {label}
      </Text>
      {meta ? (
        <Text variant="subhead" color={selected ? fg : color("textSecondary")}>
          {meta}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    borderRadius: radius.full,
  },
  regular: {
    minHeight: HEIGHT,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  compact: {
    minHeight: COMPACT_HEIGHT,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
