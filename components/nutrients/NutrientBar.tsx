import { StyleSheet, View } from "react-native";
import { radius, type FamilyKey } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";

/** A thin bar: the family's colour, grey without one, ink when it needs a look. */
export default function NutrientBar({ ratio, family, isAlert }: { ratio: number; family?: FamilyKey; isAlert?: boolean }) {
  const { color } = useColors();
  const { data } = useColorFamily(family ?? "carbs");
  const fill = isAlert ? color("text") : family ? data : color("textTertiary");
  return (
    <View style={[styles.track, { backgroundColor: color("fill") }]}>
      <View style={[styles.fill, { width: `${Math.min(1, Math.max(0, ratio)) * 100}%`, backgroundColor: fill }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: radius.full, overflow: "hidden" },
  fill: { height: 6, borderRadius: radius.full },
});
