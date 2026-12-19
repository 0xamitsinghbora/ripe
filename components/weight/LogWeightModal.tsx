import { MinusIcon, PlusIcon, type LucideIcon } from "lucide-react-native";
import { useRef, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { saveWeight } from "@/lib/body/saveWeight";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { weightNote } from "@/lib/progress/weightNote";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { radius, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useKeyboardHeight from "@/lib/ui/useKeyboardHeight";
import { weightInUnit, weightToKg } from "@/lib/units/conversions";
import { formatLocalDate, formatTime } from "@/lib/units/temporal";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { parseLocaleFloat, round1 } from "@/shared/math";

type Props = {
  visible: boolean;
  setVisible: (visible: boolean) => void;
};

const STEP = 0.1;
/** Nobody weighs more or less than this; a slip of the finger does. */
const LIMITS = { kg: { min: 20, max: 400 }, lbs: { min: 45, max: 880 } };
/** Someone with no weight on file at all. */
const FALLBACK_KG = 70;

/**
 * Today's weight in one tap: it opens on the last weigh-in, so most days it's
 * a nudge and Save. Tap the number to type it.
 */
export default function LogWeightModal({ visible, setVisible }: Props) {
  // A fresh form each time it opens, kept while it slides away.
  const [opened, setOpened] = useState(0);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setOpened(opened + 1);
  }
  const close = () => {
    setVisible(false);
  };
  return (
    <ModalSheet visible={visible} onClose={close} style={styles.sheet}>
      <WeightForm key={opened} onClose={close} />
    </ModalSheet>
  );
}

function WeightForm({ onClose }: { onClose: () => void }) {
  const { color } = useColors();
  const unit = useWeightUnit();
  const inputRef = useRef<TextInput>(null);
  const keyboardHeight = useKeyboardHeight();
  const last = useWeighIns().at(-1);
  const profileKg = useProfile().data?.weight;
  const start = round1(weightInUnit(last?.kg ?? profileKg ?? FALLBACK_KG, unit)).toFixed(1);
  const [text, setText] = useState(start);
  const [now] = useState(() => Date.now());

  const { min, max } = LIMITS[unit];
  const value = parseLocaleFloat(text);
  const isValid = Number.isFinite(value) && value >= min && value <= max;

  const step = (by: number) => {
    const from = isValid ? value : Number(start);
    setText(round1(Math.min(max, Math.max(min, from + by))).toFixed(1));
  };

  const save = () => {
    if (!isValid) return;
    onClose();
    saveWeight(weightToKg(value, unit), unit);
  };

  const stepButton = (Glyph: LucideIcon, label: string, by: number) => (
    <PressableScale
      feedback="selection"
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        step(by);
      }}
      style={[styles.step, { backgroundColor: color("fill") }]}
    >
      <Glyph size={22} strokeWidth={2.2} color={color("text")} />
    </PressableScale>
  );

  return (
    <>
      <View style={styles.top}>
        <Text variant="title2" accessibilityRole="header">
          {"Today's weight"}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric>
          {`${formatLocalDate(now, { weekday: "short" })}, ${formatTime(now)}`}
        </Text>
      </View>
      <View style={styles.value}>
        {stepButton(MinusIcon, "Lower by 0.1", -STEP)}
        <PressableScale
          accessible={false}
          scaleTo={1}
          onPress={() => {
            inputRef.current?.focus();
          }}
          style={styles.number}
        >
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={setText}
            onSubmitEditing={save}
            keyboardType="decimal-pad"
            returnKeyType="done"
            selectTextOnFocus
            maxLength={5}
            cursorColor={color("text")}
            selectionColor={color("text", 0.2)}
            accessibilityLabel={`Weight in ${unit === "kg" ? "kilograms" : "pounds"}`}
            style={[styles.input, { color: color("text") }]}
          />
          <Text variant="headline" tone="textSecondary">
            {unit}
          </Text>
        </PressableScale>
        {stepButton(PlusIcon, "Raise by 0.1", STEP)}
      </View>
      <Text variant="subhead" tone="textSecondary" style={styles.note} accessibilityLiveRegion="polite" numeric>
        {isValid
          ? weightNote({
              value: round1(value),
              last: last && { value: round1(weightInUnit(last.kg, unit)), at: last.at },
              now,
            })
          : `Enter a weight from ${min} to ${max} ${unit}.`}
      </Text>
      <Button size="lg" disabled={!isValid} onPress={save}>
        Save
      </Button>
      {/* The sheet lives in a Modal, which doesn't move for the keyboard. */}
      {keyboardHeight > 0 ? <View style={{ height: keyboardHeight - space["2xl"] }} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: space.lg },
  top: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space.md },
  value: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  step: { width: 52, height: 52, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  number: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: space.xs },
  input: {
    fontFamily: fontFamilyFor("display", 800),
    fontSize: typeScale.display.fontSize,
    letterSpacing: typeScale.display.letterSpacing,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
    includeFontPadding: false,
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  note: { textAlign: "center" },
});
