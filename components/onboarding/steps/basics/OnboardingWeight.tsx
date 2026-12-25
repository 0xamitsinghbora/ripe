import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { parseOnboardingNumber } from "@/lib/onboarding/numericInput";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { kgToLbs, lbsToKg } from "@/lib/units/conversions";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { clamp, round1 } from "@/shared/math";
import { useAdvance } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

const KG = { min: 30, max: 300 };
const LBS = { min: 70, max: 700 };
const KG_LABEL = "kg";
const LB_LABEL = "lb";
/** Pause before a half-typed weight below the minimum counts as wrong. */
const TYPING_PAUSE_MS = 900;
const FOCUS_AFTER_SLIDE_MS = 350;

/** Where the input starts before they pick: the country's typical weight. */
function startingWeight(sex: "male" | "female" | undefined) {
  const { defaultWeight } = getUserLocaleInfo();
  return sex === "female" ? defaultWeight - 10 : defaultWeight;
}

/**
 * The unit sits beside the number, not above it, so both clear the keypad on a
 * 640 dp tall phone.
 *
 * Weight, typed: the number pad opens straight away and the first key replaces
 * the typical weight shown. The unit chosen here is the one the app shows
 * weights in.
 */
export default function OnboardingWeight() {
  const { data, setData, picked, markPicked, setHasInvalidInput } = useOnboardingContext();
  const { color } = useColors();
  const advance = useAdvance();
  const isMetric = data.measurementSystem !== "imperial";
  const limits = isMetric ? KG : LBS;

  const kg = picked.weight ? data.weight : startingWeight(data.sex);
  const shown = clamp(round1(isMetric ? kg : kgToLbs(kg)), limits.min, limits.max);

  const save = (value: number) => {
    const weight = isMetric ? value : lbsToKg(value);
    // A weight typed in is a memory until weigh-ins confirm it.
    setData((prev) =>
      prev.weight === weight ? prev : { ...prev, weight, targetWeight: weight, weighedAt: undefined },
    );
    markPicked("weight");
  };

  // Save the starting weight on arrival so Continue accepts what is shown.
  useEffect(() => {
    if (picked.weight) return;
    const weight = isMetric ? shown : lbsToKg(shown);
    setData((prev) => ({ ...prev, weight, targetWeight: weight, weighedAt: undefined }));
    markPicked("weight");
  }, [picked.weight, isMetric, shown, setData, markPicked]);

  const [text, setText] = useState(() => String(shown));
  const [paused, setPaused] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const parsed = parseOnboardingNumber(text, { ...limits, allowDecimal: true });
  // Not while someone is still typing: "7" on the way to "77" is not a mistake.
  const showError = !parsed.valid && (parsed.aboveMax || (paused && text.trim() !== ""));

  useEffect(() => {
    setHasInvalidInput(!parsed.valid);
    return () => {
      setHasInvalidInput(false);
    };
  }, [parsed.valid, setHasInvalidInput]);

  useEffect(() => {
    setPaused(false);
    const timer = setTimeout(() => {
      setPaused(true);
    }, TYPING_PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text]);

  // Once the step has slid in: a keyboard rising during the slide makes it stutter.
  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, FOCUS_AFTER_SLIDE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);

  return (
    <OnboardingStep title="Your weight today" description="Morning is best, but a guess is fine.">
      <View style={styles.container}>
        <Pressable
          style={styles.value}
          accessible={false}
          onPress={() => {
            inputRef.current?.focus();
          }}
        >
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={(raw) => {
              setText(raw);
              const next = parseOnboardingNumber(raw, { ...limits, allowDecimal: true });
              if (next.value !== undefined) save(next.value);
            }}
            onSubmitEditing={() => {
              if (parsed.valid) advance();
            }}
            keyboardType="decimal-pad"
            returnKeyType="done"
            selectTextOnFocus={Platform.OS === "ios"}
            maxLength={5}
            cursorColor={color("text")}
            selectionColor={color("text", 0.16)}
            accessibilityLabel="Type your weight"
            style={[styles.input, { color: color("text") }]}
          />
          <View style={styles.units}>
            <SegmentedControl
              size="md"
              options={[KG_LABEL, LB_LABEL]}
              selectedOption={isMetric ? KG_LABEL : LB_LABEL}
              onChange={(option) => {
                const metric = option === KG_LABEL;
                if (metric === isMetric) return;
                const next = metric ? KG : LBS;
                setData((prev) => ({ ...prev, measurementSystem: metric ? "metric" : "imperial" }));
                setText(String(clamp(round1(metric ? kg : kgToLbs(kg)), next.min, next.max)));
              }}
            />
          </View>
        </Pressable>
        <Text variant="caption" tone="textSecondary" style={styles.error} accessibilityLiveRegion="polite">
          {showError ? `Enter a weight from ${limits.min} to ${limits.max} ${isMetric ? KG_LABEL : LB_LABEL}.` : " "}
        </Text>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.sm, paddingTop: space.xs },
  units: { width: 120 },
  value: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.md },
  input: {
    backgroundColor: "transparent",
    fontFamily: fontFamilyFor("display", 800),
    fontSize: typeScale.hero.fontSize,
    lineHeight: Math.round(typeScale.hero.fontSize * 1.05),
    height: Math.round(typeScale.hero.fontSize * 1.1),
    letterSpacing: typeScale.hero.letterSpacing,
    fontVariant: ["tabular-nums"],
    textAlign: "right",
    includeFontPadding: false,
    minWidth: 96,
    paddingVertical: 0,
  },
  error: { textAlign: "center" },
});
