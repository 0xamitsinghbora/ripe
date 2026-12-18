import { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  TextInput as RNTextInput,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { MinusIcon, PlusIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import Surface from "@/components/ui/Surface";
import { haptic } from "@/lib/ui/haptics";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  parseFeetInches,
  parseOnboardingNumber,
  stepFeetInches,
  stepOnboardingNumber,
} from "@/lib/onboarding/numericInput";

const AnimatedCard = Animated.createAnimatedComponent(Surface);

/** Pause before a partially typed below-minimum value triggers the range error. */
const TYPING_PAUSE_MS = 900;
const HOLD_DELAY_MS = 380;
const HOLD_INTERVAL_MS = 85;
const HERO_FONT_SIZE = 42;

export function StepperButton({
  kind,
  disabled,
  accessibilityLabel,
  onStep,
  style,
}: {
  kind: "minus" | "plus";
  disabled: boolean;
  accessibilityLabel: string;
  onStep: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { color } = useColors();
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const didRepeat = useRef(false);

  const clearTimers = () => {
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    if (repeatTimer.current) {
      clearInterval(repeatTimer.current);
      repeatTimer.current = null;
    }
  };

  useEffect(() => clearTimers, []);

  const Icon = kind === "minus" ? MinusIcon : PlusIcon;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPressIn={() => {
        if (disabled) return;
        didRepeat.current = false;
        clearTimers();
        holdTimer.current = setTimeout(() => {
          didRepeat.current = true;
          haptic.selection();
          onStepRef.current();
          repeatTimer.current = setInterval(() => {
            haptic.selection();
            onStepRef.current();
          }, HOLD_INTERVAL_MS);
        }, HOLD_DELAY_MS);
      }}
      onPressOut={() => {
        clearTimers();
      }}
      onPress={() => {
        if (disabled) return;
        if (didRepeat.current) {
          didRepeat.current = false;
          return;
        }
        haptic.selection();
        onStepRef.current();
      }}
      style={({ pressed }) => [
        styles.stepperButton,
        {
          backgroundColor: color("surfaceRaised"),
          borderColor: color("border", 0.65),
          opacity: disabled ? 0.3 : pressed ? 0.72 : 1,
        },
        style,
      ]}
    >
      <Icon size={24} strokeWidth={2.5} color={color("text")} />
    </Pressable>
  );
}

function OnboardingStepperCard({
  isFocused,
  errorSignal,
  canStepDown,
  canStepUp,
  stepDownLabel,
  stepUpLabel,
  onStepDown,
  onStepUp,
  onCenterPress,
  hintText,
  errorText,
  muted = false,
  children,
}: {
  isFocused: boolean;
  errorSignal: number;
  canStepDown: boolean;
  canStepUp: boolean;
  stepDownLabel: string;
  stepUpLabel: string;
  onStepDown: () => void;
  onStepUp: () => void;
  onCenterPress: () => void;
  hintText: string;
  errorText?: string;
  muted?: boolean;
  children: React.ReactNode;
}) {
  const { color } = useColors();
  const focused = useSharedValue(isFocused ? 1 : 0);
  const error = useSharedValue(0);
  const shake = useSharedValue(0);

  useEffect(() => {
    focused.value = withTiming(isFocused ? 1 : 0, { duration: 180 });
  }, [isFocused, focused]);

  useEffect(() => {
    if (errorSignal === 0) return;
    error.value = withSequence(
      withTiming(1, { duration: 180 }),
      withDelay(180, withTiming(0, { duration: 200 })),
    );
    shake.value = withSequence(
      withTiming(8, { duration: 45 }),
      withTiming(-8, { duration: 45 }),
      withTiming(8, { duration: 45 }),
      withTiming(-8, { duration: 45 }),
      withTiming(0, { duration: 45 }),
    );
  }, [errorSignal, error, shake]);

  const idleBorder = color("border", 0.65);
  const activeBorder = color("accent");
  const dangerColor = color("danger");

  const cardAnimatedStyle = useAnimatedStyle(() => {
    const baseBorder = interpolateColor(focused.value, [0, 1], [idleBorder, activeBorder]);
    const borderColor = interpolateColor(error.value, [0, 1], [baseBorder, dangerColor]);
    return { borderColor, transform: [{ translateX: shake.value }] };
  });

  return (
    <View style={styles.wrapper}>
      <AnimatedCard
        tone="default"
        padding="none"
        style={[
          styles.card,
          muted && !isFocused && styles.mutedCard,
          cardAnimatedStyle,
        ]}
      >
        <StepperButton
          kind="minus"
          disabled={!canStepDown}
          accessibilityLabel={stepDownLabel}
          onStep={onStepDown}
        />
        <PressableScale feedback="light" style={styles.center} onPress={onCenterPress}>
          {children}
        </PressableScale>
        <StepperButton
          kind="plus"
          disabled={!canStepUp}
          accessibilityLabel={stepUpLabel}
          onStep={onStepUp}
        />
      </AnimatedCard>
      <Text
        variant="subhead"
        tone={errorText ? "danger" : "textSecondary"}
        style={styles.helper}
        accessibilityLiveRegion="polite"
      >
        {errorText ?? hintText}
      </Text>
    </View>
  );
}

type NumberInputProps = {
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  allowDecimal?: boolean;
  maxLength?: number;
  accessibilityLabel: string;
  stepDownLabel: string;
  stepUpLabel: string;
  errorMessage: string;
  hintText?: string;
  muted?: boolean;
  syncKey?: string | number;
  onChangeValue: (next: number) => void;
  onValidityChange?: (valid: boolean) => void;
  onSubmitValid?: () => void;
};

/**
 * Big, bold numeric input anchored in the thumb zone: tap the hero number
 * to type directly with the number pad, or tap/hold − and + to nudge it.
 */
export function OnboardingNumberInput({
  value,
  min,
  max,
  step = 1,
  unit,
  allowDecimal = false,
  maxLength,
  accessibilityLabel,
  stepDownLabel,
  stepUpLabel,
  errorMessage,
  hintText = "Tap number to type, or use − / +",
  muted = false,
  syncKey,
  onChangeValue,
  onValidityChange,
  onSubmitValid,
}: NumberInputProps) {
  const { color } = useColors();
  const inputRef = useRef<RNTextInput>(null);
  const [text, setText] = useState(() => String(value));
  const [isFocused, setIsFocused] = useState(false);
  const [triedDone, setTriedDone] = useState(false);
  const [paused, setPaused] = useState(false);
  const [errorSignal, setErrorSignal] = useState(0);

  // Sync displayed text when unit or external syncKey switches.
  const prevSyncKey = useRef(syncKey);
  useEffect(() => {
    if (prevSyncKey.current === syncKey) return;
    prevSyncKey.current = syncKey;
    setText(String(value));
    setTriedDone(false);
    onValidityChange?.(true);
  }, [syncKey, value, onValidityChange]);

  const parsed = parseOnboardingNumber(text, { min, max, allowDecimal });
  const onValidityChangeRef = useRef(onValidityChange);
  onValidityChangeRef.current = onValidityChange;

  useEffect(() => {
    onValidityChangeRef.current?.(parsed.valid);
  }, [parsed.valid]);

  useEffect(
    () => () => {
      onValidityChangeRef.current?.(true);
    },
    [],
  );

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

  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => {
      inputRef.current?.blur();
    });
    return () => {
      sub.remove();
    };
  }, []);

  const showError = !parsed.valid && text.trim() !== "" && (triedDone || paused || parsed.aboveMax);

  const handleChangeText = (raw: string) => {
    setText(raw);
    const next = parseOnboardingNumber(raw, { min, max, allowDecimal });
    if (next.valid && next.value !== undefined) {
      onChangeValue(next.value);
    }
  };

  const applyStep = (delta: number) => {
    const base = parsed.valid && parsed.value !== undefined ? parsed.value : value;
    const next = stepOnboardingNumber(base, delta, { min, max, allowDecimal });
    setText(String(next));
    setTriedDone(false);
    onChangeValue(next);
  };

  const handleSubmit = () => {
    if (!parsed.valid) {
      setTriedDone(true);
      setErrorSignal((s) => s + 1);
      return;
    }
    onSubmitValid?.();
  };

  const displayValue = parsed.valid && parsed.value !== undefined ? parsed.value : value;

  return (
    <OnboardingStepperCard
      isFocused={isFocused}
      errorSignal={errorSignal}
      canStepDown={displayValue > min}
      canStepUp={displayValue < max}
      stepDownLabel={stepDownLabel}
      stepUpLabel={stepUpLabel}
      onStepDown={() => {
        applyStep(-step);
      }}
      onStepUp={() => {
        applyStep(step);
      }}
      onCenterPress={() => {
        inputRef.current?.focus();
      }}
      hintText={hintText}
      errorText={showError ? errorMessage : undefined}
      muted={muted}
    >
      <View style={styles.valueRow}>
        <RNTextInput
          ref={inputRef}
          value={text}
          onChangeText={handleChangeText}
          onFocus={() => {
            setIsFocused(true);
          }}
          onBlur={() => {
            setIsFocused(false);
            setTriedDone(true);
          }}
          onSubmitEditing={handleSubmit}
          keyboardType={allowDecimal ? "decimal-pad" : "number-pad"}
          returnKeyType="done"
          selectTextOnFocus
          maxLength={maxLength}
          cursorColor={color("accent")}
          selectionColor={Platform.select({
            ios: color("accent"),
            android: color("accent", 0.22),
          })}
          accessibilityLabel={accessibilityLabel}
          style={[styles.heroInput, { color: color("text") }]}
        />
        {unit ? (
          <Text variant="title2" tone="textSecondary" weight="600">
            {unit}
          </Text>
        ) : null}
      </View>
    </OnboardingStepperCard>
  );
}

type FeetInchesProps = {
  totalInches: number;
  minInches: number;
  maxInches: number;
  errorMessage: string;
  hintText?: string;
  syncKey?: string | number;
  onChangeInches: (nextTotalInches: number) => void;
  onValidityChange?: (valid: boolean) => void;
  onSubmitValid?: () => void;
};

/** Dual-field feet & inches variant using the exact same stepper card frame. */
export function OnboardingFeetInchesInput({
  totalInches,
  minInches,
  maxInches,
  errorMessage,
  hintText = "Tap numbers to type, or use − / +",
  syncKey,
  onChangeInches,
  onValidityChange,
  onSubmitValid,
}: FeetInchesProps) {
  const { color } = useColors();
  const ftRef = useRef<RNTextInput>(null);
  const inRef = useRef<RNTextInput>(null);

  const [ftText, setFtText] = useState(() => String(Math.floor(totalInches / 12)));
  const [inText, setInText] = useState(() => String(totalInches % 12));
  const [focusedField, setFocusedField] = useState<"ft" | "in" | null>(null);
  const [triedDone, setTriedDone] = useState(false);
  const [paused, setPaused] = useState(false);
  const [errorSignal, setErrorSignal] = useState(0);

  const prevSyncKey = useRef(syncKey);
  useEffect(() => {
    if (prevSyncKey.current === syncKey) return;
    prevSyncKey.current = syncKey;
    setFtText(String(Math.floor(totalInches / 12)));
    setInText(String(totalInches % 12));
    setTriedDone(false);
    onValidityChange?.(true);
  }, [syncKey, totalInches, onValidityChange]);

  const parsed = parseFeetInches(ftText, inText, { minInches, maxInches });
  const onValidityChangeRef = useRef(onValidityChange);
  onValidityChangeRef.current = onValidityChange;

  useEffect(() => {
    onValidityChangeRef.current?.(parsed.valid);
  }, [parsed.valid]);

  useEffect(
    () => () => {
      onValidityChangeRef.current?.(true);
    },
    [],
  );

  useEffect(() => {
    setPaused(false);
    if (ftText === "" && inText === "") return;
    const timer = setTimeout(() => {
      setPaused(true);
    }, TYPING_PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [ftText, inText]);

  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => {
      ftRef.current?.blur();
      inRef.current?.blur();
    });
    return () => {
      sub.remove();
    };
  }, []);

  const showError =
    !parsed.valid &&
    (ftText.trim() !== "" || inText.trim() !== "") &&
    (triedDone || paused || parsed.aboveMax);

  const handleChangeFt = (raw: string) => {
    setFtText(raw);
    const next = parseFeetInches(raw, inText, { minInches, maxInches });
    if (next.valid && next.totalInches !== undefined) {
      onChangeInches(next.totalInches);
    }
    if (/^[4-8]$/.test(raw.trim())) {
      inRef.current?.focus();
    }
  };

  const handleChangeIn = (raw: string) => {
    setInText(raw);
    const next = parseFeetInches(ftText, raw, { minInches, maxInches });
    if (next.valid && next.totalInches !== undefined) {
      onChangeInches(next.totalInches);
    }
  };

  const applyStep = (delta: number) => {
    const base = parsed.valid && parsed.totalInches !== undefined ? parsed.totalInches : totalInches;
    const stepped = stepFeetInches(base, delta, { minInches, maxInches });
    setFtText(String(stepped.feet));
    setInText(String(stepped.inches));
    setTriedDone(false);
    onChangeInches(stepped.totalInches);
  };

  const handleSubmit = () => {
    if (!parsed.valid) {
      setTriedDone(true);
      setErrorSignal((s) => s + 1);
      return;
    }
    onSubmitValid?.();
  };

  const shownInches = parsed.valid && parsed.totalInches !== undefined ? parsed.totalInches : totalInches;

  return (
    <OnboardingStepperCard
      isFocused={focusedField !== null}
      errorSignal={errorSignal}
      canStepDown={shownInches > minInches}
      canStepUp={shownInches < maxInches}
      stepDownLabel="Decrease height"
      stepUpLabel="Increase height"
      onStepDown={() => {
        applyStep(-1);
      }}
      onStepUp={() => {
        applyStep(1);
      }}
      onCenterPress={() => {
        ftRef.current?.focus();
      }}
      hintText={hintText}
      errorText={showError ? errorMessage : undefined}
    >
      <View style={styles.dualRow}>
        <Pressable
          style={styles.valuePair}
          onPress={() => {
            ftRef.current?.focus();
          }}
        >
          <RNTextInput
            ref={ftRef}
            value={ftText}
            onChangeText={handleChangeFt}
            onFocus={() => {
              setFocusedField("ft");
            }}
            onBlur={() => {
              setFocusedField((curr) => (curr === "ft" ? null : curr));
              setTriedDone(true);
            }}
            onSubmitEditing={() => {
              inRef.current?.focus();
            }}
            keyboardType="number-pad"
            returnKeyType="next"
            selectTextOnFocus
            maxLength={1}
            cursorColor={color("accent")}
            selectionColor={Platform.select({
              ios: color("accent"),
              android: color("accent", 0.22),
            })}
            accessibilityLabel="Height in feet"
            style={[styles.heroInputCompact, { color: color("text") }]}
          />
          <Text variant="title2" tone="textSecondary" weight="600">
            ft
          </Text>
        </Pressable>
        <Pressable
          style={styles.valuePair}
          onPress={() => {
            inRef.current?.focus();
          }}
        >
          <RNTextInput
            ref={inRef}
            value={inText}
            onChangeText={handleChangeIn}
            onFocus={() => {
              setFocusedField("in");
            }}
            onBlur={() => {
              setFocusedField((curr) => (curr === "in" ? null : curr));
              setTriedDone(true);
            }}
            onSubmitEditing={handleSubmit}
            keyboardType="number-pad"
            returnKeyType="done"
            selectTextOnFocus
            maxLength={2}
            cursorColor={color("accent")}
            selectionColor={Platform.select({
              ios: color("accent"),
              android: color("accent", 0.22),
            })}
            accessibilityLabel="Height in inches"
            style={[styles.heroInputCompact, { color: color("text") }]}
          />
          <Text variant="title2" tone="textSecondary" weight="600">
            in
          </Text>
        </Pressable>
      </View>
    </OnboardingStepperCard>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: space.md,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 100,
    borderWidth: 2,
    borderRadius: radius.lg,
    ...continuousCurve,
    padding: space.md,
    gap: space.sm,
  },
  mutedCard: {
    opacity: 0.68,
  },
  stepperButton: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    ...continuousCurve,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  center: {
    flex: 1,
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
  },
  valueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    gap: space.xs,
  },
  dualRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    gap: space.lg,
  },
  valuePair: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
  heroInput: {
    fontFamily: fontFamilyFor("display", 400),
    fontSize: HERO_FONT_SIZE,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
    includeFontPadding: false,
    minWidth: 72,
    paddingVertical: 0,
    paddingHorizontal: space.xs,
  },
  heroInputCompact: {
    fontFamily: fontFamilyFor("display", 400),
    fontSize: HERO_FONT_SIZE,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
    includeFontPadding: false,
    minWidth: 38,
    paddingVertical: 0,
    paddingHorizontal: 2,
  },
  helper: {
    textAlign: "center",
    minHeight: 40,
  },
});
