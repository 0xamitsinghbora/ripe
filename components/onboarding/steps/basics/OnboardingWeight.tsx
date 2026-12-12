import Button from "@/components/ui/Button";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import TextInput, { type TextInputHandle } from "@/components/ui/TextInput";
import WeightPicker from "@/components/weight/WeightPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useTranslation } from "@/lib/i18n";
import { minTouch, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { PencilIcon } from "lucide-react-native";
import kgToLbs from "@/lib/units/kgToLbs";
import lbsToKg from "@/lib/units/lbsToKg";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

const KG = { min: 30, max: 300 };
const LBS = { min: 70, max: 700 };

const clamp = (value: number, { min, max }: { min: number; max: number }) =>
  Math.min(Math.max(value, min), max);
const round1 = (value: number) => Math.round(value * 10) / 10;
/** How long typing stops before a too-small weight is called out. */
const TYPING_PAUSE_MS = 900;

/** Where the ruler starts before they pick: the country's typical weight. */
function startingWeight(country: string | undefined, sex: "male" | "female" | undefined) {
  const { defaultWeight } = getUserLocaleInfo(country);
  return sex === "female" ? defaultWeight - 10 : defaultWeight;
}

/**
 * Weight on a ruler, or typed: a fling moves the ruler only a few kilos, so
 * tapping the number opens a number pad. The unit chosen here is the one the
 * app shows weights in.
 */
export default function OnboardingWeight() {
  const { data, setData, picked, markPicked, setHasInvalidInput } = useOnboardingContext();
  const { t } = useTranslation();
  const { color } = useColors();
  const isMetric = data.measurementSystem !== "imperial";
  const limits = isMetric ? KG : LBS;
  const unit = isMetric ? t("onboarding.weight.kg") : t("onboarding.weight.lbs");

  const kg = picked.weight ? data.weight : startingWeight(data.country, data.sex);
  const shown = clamp(round1(isMetric ? kg : kgToLbs(kg)), limits);

  const advance = useAdvanceAfterPick();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  // The range error waits for Done (or leaving the box): "6" on the way to
  // "68" isn't a mistake yet.
  const [triedDone, setTriedDone] = useState(false);
  // The ruler only reads its start once, so it is remounted after typing.
  const [rulerKey, setRulerKey] = useState(0);

  const save = (value: number) => {
    const weight = isMetric ? value : lbsToKg(value);
    // A weight typed in is a memory until weigh-ins confirm it.
    setData((prev) =>
      prev.weight === weight ? prev : { ...prev, weight, targetWeight: weight, weighedAt: undefined },
    );
    markPicked("weight");
  };

  // Save the ruler's starting weight on arrival, as the birth year step does,
  // so someone who weighs exactly that can tap Next without moving it.
  useEffect(() => {
    if (picked.weight) return;
    const weight = isMetric ? shown : lbsToKg(shown);
    setData((prev) => ({ ...prev, weight, targetWeight: weight, weighedAt: undefined }));
    markPicked("weight");
  }, [picked.weight, isMetric, shown, setData, markPicked]);

  const inputRef = useRef<TextInputHandle>(null);
  const parse = (value: string) => parseFloat(value.replace(",", "."));
  const isValid = (value: number) =>
    Number.isFinite(value) && value >= limits.min && value <= limits.max;
  const typed = parse(text);
  const isTypedValid = isValid(typed);
  // An empty box blocks too: moving on would silently keep the old weight (ISS-003).
  const isTypedBlocking = typing && !isTypedValid;
  // More digits only make it bigger, so above the maximum it can't recover:
  // say so at once. Below the minimum ("15" in kg) it may be on its way to
  // "150", so the error waits for a short pause in typing.
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    setPaused(false);
    if (text === "") return;
    const timer = setTimeout(() => {
      setPaused(true);
    }, TYPING_PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text]);
  const showRangeError =
    isTypedBlocking &&
    text !== "" &&
    (triedDone || paused || (Number.isFinite(typed) && typed > limits.max));

  // Next stays disabled while the box holds a weight that can't be saved,
  // instead of moving on with the old one.
  useEffect(() => {
    setHasInvalidInput(isTypedBlocking);
  }, [isTypedBlocking, setHasInvalidInput]);
  useEffect(
    () => () => {
      setHasInvalidInput(false);
    },
    [setHasInvalidInput],
  );

  const changeText = (value: string) => {
    setText(value);
    // Saved as they type, so Next uses the typed weight even without Done.
    const number = parse(value);
    if (isValid(number)) save(round1(number));
  };

  const finishTyping = () => {
    if (isTypedBlocking) {
      setTriedDone(true);
      inputRef.current?.flashError();
      return false;
    }
    setRulerKey((k) => k + 1);
    setTyping(false);
    return true;
  };

  // The keyboard's ✓ and the Done button save and move on, so typing is
  // type → ✓, not type → Done → Next.
  const submitTyping = () => {
    if (finishTyping()) advance();
  };

  const startTyping = () => {
    setText(picked.weight ? String(shown) : "");
    setTriedDone(false);
    setTyping(true);
  };

  const kgLabel = t("onboarding.weight.kilograms");
  const lbsLabel = t("onboarding.weight.pounds");

  return (
    <OnboardingStep title={t("onboarding.weight.title")}>
      <View style={styles.container}>
        <View style={styles.units}>
          <SegmentedControl
            options={[kgLabel, lbsLabel]}
            selectedOption={isMetric ? kgLabel : lbsLabel}
            onChange={(option) => {
              setTyping(false);
              setData((prev) => ({
                ...prev,
                measurementSystem: option === kgLabel ? "metric" : "imperial",
              }));
            }}
          />
        </View>
        {typing ? (
          <View style={styles.typing}>
            <TextInput
              ref={inputRef}
              autoFocus
              selectTextOnFocus
              keyboardType="decimal-pad"
              value={text}
              onChangeText={changeText}
              suffix={unit}
              returnKeyType="done"
              onSubmitEditing={submitTyping}
              onBlur={() => {
                setTriedDone(true);
              }}
              accessibilityLabel={t("onboarding.weight.title")}
            />
            {/* Space kept for the error, so the box and the unit toggle don't
                jump when it appears. No Done button: Next sits above the
                keyboard, and the keyboard's ✓ saves and moves on too. */}
            <Text
              variant="subhead"
              tone="danger"
              style={[styles.note, styles.error, !showRangeError && styles.hidden]}
              accessibilityElementsHidden={!showRangeError}
              accessibilityLiveRegion="polite"
            >
              {t("onboarding.weight.outOfRange", { min: limits.min, max: limits.max, unit })}
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.ruler}>
              <WeightPicker
                key={`${isMetric ? "kg" : "lbs"}-${rulerKey}`}
                minWeight={limits.min}
                maxWeight={limits.max}
                initialWeight={shown}
                formatWeight={
                  isMetric
                    ? (value: number) => {
                        "worklet";
                        return `${value} kg`;
                      }
                    : (value: number) => {
                        "worklet";
                        return `${value} lbs`;
                      }
                }
                onChange={save}
                onPressValue={startTyping}
                valueAccessibilityLabel={t("onboarding.weight.typeIt")}
              />
            </View>
            {/* The visible cue that the number can be typed, and a full-size
                target for it. */}
            <Button variant="secondary" size="sm" style={styles.typeButton} onPress={startTyping}>
              <View style={styles.typeButtonContent}>
                <PencilIcon size={16} color={color("text")} />
                <Text variant="subhead" weight="600">
                  {t("onboarding.weight.typeIt")}
                </Text>
              </View>
            </Button>
            {/* Always shown: removing it after the first pick made the
                centered ruler jump down. */}
            <Text variant="subhead" tone="textSecondary" style={styles.note}>
              {t("onboarding.weight.hint")}
            </Text>
          </>
        )}
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    gap: space.lg,
  },
  units: {
    alignItems: "center",
  },
  // Tall enough that the tappable number above the ticks is ~60dp, not ~42.
  ruler: {
    height: 200,
  },
  typeButton: {
    alignSelf: "center",
    minHeight: minTouch,
  },
  typeButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  typing: {
    gap: space.md,
  },
  note: {
    textAlign: "center",
  },
  // Two lines' worth, enough for the error in Hindi too.
  error: {
    minHeight: 44,
  },
  hidden: {
    opacity: 0,
  },
});
