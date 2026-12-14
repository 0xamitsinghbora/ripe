import type { ColorName } from "@/lib/ui/getColor";
import { space, type TypeVariant } from "@/lib/ui/tokens";
import { StyleSheet, View, type ViewStyle } from "react-native";
import AnimatedNumber from "./AnimatedNumber";
import Text from "./Text";

type Props = {
  value: string | number;
  /** Lighter suffix after the number: "kcal", "g", "/ 2500". */
  unit?: string;
  /** Grey label under the number: "Calories left". */
  label?: string;
  size?: "display" | "title1" | "title2" | "headline";
  tone?: ColorName;
  align?: "start" | "center";
  selectable?: boolean;
  style?: ViewStyle;
};

const unitVariant: Record<NonNullable<Props["size"]>, TypeVariant> = {
  display: "title2",
  title1: "headline",
  title2: "subhead",
  headline: "caption",
};

/**
 * A number as the hero: small-caps label, then the big tabular figure and a
 * lighter unit. `CALORIES LEFT` / `1,448 kcal`. Integers count to new values.
 */
export default function Stat({
  value,
  unit,
  label,
  size = "title1",
  tone = "text",
  align = "start",
  selectable = false,
  style,
}: Props) {
  const formatted = typeof value === "number" ? value.toLocaleString() : value;
  const alignItems = align === "center" ? "center" : "flex-start";

  return (
    <View style={[{ alignItems }, styles.stack, style]}>
      {label ? (
        <Text variant="overline" tone="textSecondary">
          {label}
        </Text>
      ) : null}
      <View style={styles.line}>
        {typeof value === "number" && Number.isInteger(value) ? (
          <AnimatedNumber variant={size} tone={tone} value={value} />
        ) : (
          <Text variant={size} tone={tone} numeric selectable={selectable}>
            {formatted}
          </Text>
        )}
        {unit ? (
          <Text variant={unitVariant[size]} tone="textTertiary" numeric style={styles.unit}>
            {unit}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: space.xs,
  },
  line: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
  unit: {
    fontWeight: "500",
  },
});
