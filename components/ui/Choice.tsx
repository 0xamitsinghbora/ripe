import { StyleSheet, View } from "react-native";
import { CheckIcon, type LucideIcon } from "lucide-react-native";
import { continuousCurve, radius, shadowFor, space, type FamilyKey } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import IconTile from "./IconTile";
import PressableScale from "./PressableScale";
import Text from "./Text";

type Props = {
  title: string;
  subtitle?: string;
  selected: boolean;
  /** Several can be picked: a checkbox instead of a radio. */
  multi?: boolean;
  family?: FamilyKey | "neutral";
  icon?: LucideIcon;
  onPress: () => void;
  testID?: string;
};

/** An option card for onboarding and settings. Selected: an ink ring and a filled mark. */
export default function Choice({ title, subtitle, selected, multi = false, family = "carbs", icon, onPress, testID }: Props) {
  const { color, scheme } = useColors();
  return (
    <PressableScale
      testID={testID}
      feedback="selection"
      onPress={onPress}
      accessibilityRole={multi ? "checkbox" : "radio"}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      style={[
        styles.card,
        continuousCurve,
        {
          backgroundColor: color("surface"),
          // Always 2px, so selecting doesn't move the content.
          borderColor: color(selected ? "text" : "surface"),
          boxShadow: shadowFor("card", scheme),
        },
      ]}
    >
      {icon ? <IconTile family={family} icon={icon} /> : null}
      <View style={styles.text}>
        <Text weight="700">{title}</Text>
        {subtitle ? (
          <Text variant="caption" tone="textSecondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.mark,
          multi ? styles.box : styles.radio,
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
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderRadius: radius.md,
    borderWidth: 2,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  mark: { width: 24, height: 24, borderWidth: 2, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  radio: { borderRadius: radius.full },
  box: { borderRadius: radius.xs },
});
