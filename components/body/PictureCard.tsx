import { StyleSheet } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { continuousCurve, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  label: string;
  selected: boolean;
  /** `lg` for two side by side, `sm` for a grid. */
  size?: "sm" | "lg";
  onPress: () => void;
  /** The character. */
  children: React.ReactNode;
};

/** One character to pick, with its name under it. Selected: an ink ring. */
export default function PictureCard({ label, selected, size = "sm", onPress, children }: Props) {
  const { color, scheme } = useColors();
  return (
    <PressableScale
      feedback="selection"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={[
        styles.card,
        continuousCurve,
        size === "lg" ? styles.lg : styles.sm,
        {
          backgroundColor: color("surface"),
          // Always 2px, so selecting doesn't move the picture.
          borderColor: color(selected ? "text" : "surface"),
          boxShadow: shadowFor("card", scheme),
        },
      ]}
    >
      {children}
      <Text
        variant={size === "lg" ? "body" : "caption"}
        weight={size === "lg" || selected ? "700" : "500"}
        tone={size === "lg" || selected ? "text" : "textSecondary"}
        numberOfLines={2}
        style={styles.label}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, alignItems: "center", borderWidth: 2, overflow: "hidden" },
  label: { textAlign: "center", paddingHorizontal: space.xs },
  lg: { borderRadius: radius.lg, gap: space.md, paddingTop: space.md, paddingBottom: space.lg },
  sm: { borderRadius: radius.md, gap: space.xs, paddingTop: space.sm, paddingBottom: 10 },
});
