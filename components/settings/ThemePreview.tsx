import { CheckIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import getColor, { type ColorScheme } from "@/lib/ui/getColor";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  label: string;
  /** Both: the phone decides, drawn half and half. */
  schemes: readonly ColorScheme[];
  selected: boolean;
  onPress: () => void;
};

/** A tiny screen in that look's own colours: a title bar and three cards. */
function TinyScreen({ scheme, half }: { scheme: ColorScheme; half?: "left" | "right" }) {
  const block = { backgroundColor: getColor("surface", undefined, scheme) };
  return (
    <View style={[styles.screen, { backgroundColor: getColor("bg", undefined, scheme) }]}>
      {/* A half shows its part of one whole screen. */}
      <View style={[styles.inner, half ? styles.whole : null, half === "right" ? styles.right : null]}>
        <View style={[styles.title, { backgroundColor: getColor("textSecondary", undefined, scheme) }]} />
        <View style={[styles.hero, block]} />
        <View style={[styles.row, block]} />
        <View style={[styles.row, block]} />
      </View>
    </View>
  );
}

/** One look to pick, as a picture of the app in it. */
export default function ThemePreview({ label, schemes, selected, onPress }: Props) {
  const { color } = useColors();
  return (
    <PressableScale
      feedback="selection"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={styles.option}
    >
      <View
        style={[styles.card, continuousCurve, { borderColor: color(selected ? "text" : "border") }]}
        importantForAccessibility="no-hide-descendants"
      >
        {schemes.length === 1 ? (
          <TinyScreen scheme={schemes[0]} />
        ) : (
          schemes.map((scheme, i) => <TinyScreen key={scheme} scheme={scheme} half={i === 0 ? "left" : "right"} />)
        )}
      </View>
      <Text variant="subhead" weight={selected ? "800" : "600"} numberOfLines={2} style={styles.label}>
        {label}
      </Text>
      <View
        style={[
          styles.radio,
          selected
            ? { backgroundColor: color("accent"), borderColor: color("accent") }
            : { borderColor: color("textTertiary") },
        ]}
      >
        {selected ? <CheckIcon size={14} strokeWidth={3} color={color("onAccent")} /> : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  option: { flex: 1, alignItems: "center", gap: space.sm },
  card: {
    width: "100%",
    height: 170,
    flexDirection: "row",
    borderRadius: radius.md,
    borderWidth: 2,
    overflow: "hidden",
  },
  screen: { flex: 1, overflow: "hidden" },
  inner: { flex: 1, padding: space.sm, paddingTop: space.md, gap: 6 },
  whole: { width: "200%" },
  right: { marginStart: "-100%" },
  title: { width: "55%", height: 7, borderRadius: radius.full, marginBottom: 2 },
  hero: { height: 48, borderRadius: radius.xs },
  row: { height: 22, borderRadius: radius.xs },
  // Grows, so the radios line up when one name takes two lines.
  label: { flexGrow: 1, textAlign: "center" },
  radio: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
