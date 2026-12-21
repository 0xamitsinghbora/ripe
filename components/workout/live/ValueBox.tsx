import { MinusIcon, PlusIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { continuousCurve, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  value: number;
  unit: string;
  /** "Weight" or "Reps", for screen readers. */
  label: string;
  /** Optional subtle caption under the value (e.g. "Per dumbbell"). */
  hint?: string;
  decimals?: boolean;
  onChange: (value: number) => void;
  onStep: (direction: 1 | -1) => void;
};

const VALUE_SIZE = 32;

/** One big number of a set: tap it to type, or use − and +. */
export default function ValueBox({ value, unit, label, hint, decimals = false, onChange, onStep }: Props) {
  const { color, scheme } = useColors();
  // The text as typed ("12." on the way to 12.5); null shows the saved value.
  const [typed, setTyped] = useState<string | null>(null);

  const button = (direction: 1 | -1) => {
    const Glyph = direction === 1 ? PlusIcon : MinusIcon;
    return (
      <PressableScale
        feedback="selection"
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`${direction === 1 ? "More" : "Less"} ${label.toLowerCase()}`}
        disabled={direction === -1 && value <= 0}
        onPress={() => {
          setTyped(null);
          onStep(direction);
        }}
        style={[styles.button, { backgroundColor: color("fill") }]}
      >
        <Glyph size={18} strokeWidth={2.4} color={color("text")} />
      </PressableScale>
    );
  };

  return (
    <View style={[styles.box, continuousCurve, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}>
      <View style={styles.value}>
        <TextInput
          value={typed ?? String(value)}
          accessibilityLabel={`${label}, ${unit}`}
          keyboardType={decimals ? "decimal-pad" : "number-pad"}
          placeholder={String(value)}
          placeholderTextColor={color("textTertiary")}
          maxLength={5}
          maxFontSizeMultiplier={1.2}
          cursorColor={color("text")} selectionColor={color("text", 0.2)}
          onFocus={() => {
            // Emptied with the number as the hint, so typing replaces it. Selecting it
            // instead breaks on Android: it selects again whenever the width changes.
            setTyped("");
          }}
          onBlur={() => {
            setTyped(null);
          }}
          onChangeText={(text) => {
            setTyped(text);
            const next = Number(text.replace(",", "."));
            if (text.trim() && Number.isFinite(next) && next >= 0) onChange(next);
          }}
          style={[styles.input, { color: color("text") }]}
        />
        <Text variant="callout" weight="600" tone="textSecondary">
          {unit}
        </Text>
      </View>
      {hint ? (
        <Text variant="caption" tone="textTertiary" style={styles.hint}>
          {hint}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        {button(-1)}
        {button(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, minWidth: 0, borderRadius: radius.md, paddingVertical: space.md, alignItems: "center", gap: space.sm },
  value: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: space.xs },
  input: {
    minWidth: 40,
    padding: 0,
    textAlign: "center",
    fontFamily: fontFamilyFor("text", 800),
    fontSize: VALUE_SIZE,
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
  },
  buttons: { flexDirection: "row", gap: space.sm },
  hint: { marginTop: -space.xs },
  button: { width: 44, height: 44, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
