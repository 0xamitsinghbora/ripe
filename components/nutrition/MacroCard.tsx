import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { radius, space, type FamilyKey } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useLargeText from "@/lib/ui/useLargeText";
import useColors from "@/lib/ui/useColors";
import { formatNumber } from "@/shared/math";

type Props = {
  family: FamilyKey;
  label: string;
  value: number;
  /** Left out: only the amount, no bar (one meal has no target of its own). */
  target?: number;
  /** "g" is read out as "grams"; anything else is read as written. */
  unit?: string;
};

/** A small tinted card: how much of one nutrient, against its target. Put three in a row, gap 8. */
export default function MacroCard({ family, label, value, target, unit = "g" }: Props) {
  const { data } = useColorFamily(family);
  const { color, scheme } = useColors();
  const isLarge = useLargeText();
  const shown = Math.round(value);
  const ratio = target ? Math.min(1, Math.max(0, value / target)) : 0;
  const unitName = unit === "g" ? "grams" : unit;
  const goal = target === undefined ? undefined : Math.round(target);

  return (
    <Surface
      tint={family}
      padding="none"
      accessible
      accessibilityLabel={`${label}, ${shown}${goal === undefined ? "" : ` of ${goal}`} ${unitName}`}
      style={[styles.card, isLarge && styles.stacked]}
    >
      <Text variant="caption" weight="700" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="headline" weight="800" numeric numberOfLines={1} adjustsFontSizeToFit>
        {formatNumber(shown)}
        <Text variant="caption" weight="600" numeric>{`${goal === undefined ? "" : ` / ${formatNumber(goal)}`} ${unit}`}</Text>
      </Text>
      {goal === undefined ? null : (
        <View style={[styles.track, { backgroundColor: color("white", scheme === "dark" ? 0.08 : 0.75) }]}>
          <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: data }]} />
        </View>
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 0, borderRadius: radius.md, padding: space.md, gap: space.xs },
  // One card per row (see StackRow): as tall as its text.
  stacked: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  track: { height: 5, marginTop: space.xs, borderRadius: radius.full, overflow: "hidden" },
  fill: { height: 5, borderRadius: radius.full },
});
