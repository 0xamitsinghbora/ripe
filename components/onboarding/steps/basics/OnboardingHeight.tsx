import { useCallback, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { space } from "@/lib/ui/tokens";
import { inToM, mToIn } from "@/lib/units/conversions";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { clamp } from "@/shared/math";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import { OnboardingFeetInchesInput, OnboardingNumberInput } from "../../OnboardingNumberInput";
import OnboardingStep from "../../OnboardingStep";

const CM = { min: 120, max: 240 };
const INCHES = { min: 48, max: 96 };

type Unit = "cm" | "ft_in";

/**
 * Where the input starts before they pick: the country's typical height,
 * a little shorter for women.
 */
function startingHeight(sex: "male" | "female" | undefined) {
  const { defaultHeight } = getUserLocaleInfo();
  return sex === "female" ? defaultHeight - 0.12 : defaultHeight;
}

/**
 * Height in the thumb zone: unit toggle above a big, bold numeric stepper card
 * that also opens the number pad on tap. Height itself is always stored in metres.
 */
export default function OnboardingHeight() {
  const { data, setData, picked, markPicked, heightUnit, setHeightUnit, setHasInvalidInput } =
    useOnboardingContext();
  const advance = useAdvanceAfterPick();

  // Kept in the onboarding context, so Back shows the unit they picked.
  const unit: Unit =
    heightUnit ??
    (data.measurementSystem === "imperial" || getUserLocaleInfo().heightUnit === "ft_in"
      ? "ft_in"
      : "cm");
  const isCm = unit === "cm";

  const meters = picked.height ? data.height : startingHeight(data.sex);

  // Save the starting height on arrival so Next accepts what is shown.
  useEffect(() => {
    if (picked.height) return;
    const start = startingHeight(data.sex);
    const height = isCm
      ? clamp(Math.round(start * 100), CM.min, CM.max) / 100
      : Math.round(inToM(clamp(Math.round(mToIn(start)), INCHES.min, INCHES.max)) * 100) / 100;
    setData((prev) => ({ ...prev, height }));
    markPicked("height");
  }, [picked.height, data.sex, isCm, setData, markPicked]);

  const cmValue = clamp(Math.round(meters * 100), CM.min, CM.max);
  const inchesValue = clamp(Math.round(mToIn(meters)), INCHES.min, INCHES.max);

  const cmLabel = "Centimeters";
  const ftLabel = "Feet & inches";

  const handleValidityChange = useCallback(
    (valid: boolean) => {
      setHasInvalidInput(!valid);
    },
    [setHasInvalidInput],
  );

  return (
    <OnboardingStep
      eyebrow="Body metrics"
      eyebrowTone="diet"
      title="How tall are you?"
      highlight="tall"
      highlightTone="diet"
      inputLow
    >
      <View style={styles.container}>
        <SegmentedControl
          size="md"
          options={[ftLabel, cmLabel]}
          selectedOption={isCm ? cmLabel : ftLabel}
          onChange={(option) => {
            setHeightUnit(option === cmLabel ? "cm" : "ft_in");
          }}
        />
        {isCm ? (
          <OnboardingNumberInput
            value={cmValue}
            min={CM.min}
            max={CM.max}
            unit="cm"
            maxLength={3}
            syncKey={unit}
            accessibilityLabel="How tall are you in centimeters?"
            stepDownLabel="Decrease height"
            stepUpLabel="Increase height"
            errorMessage={`Enter a height from ${CM.min} to ${CM.max} cm.`}
            onChangeValue={(cm) => {
              setData((prev) => ({ ...prev, height: cm / 100 }));
              markPicked("height");
            }}
            onValidityChange={handleValidityChange}
            onSubmitValid={advance}
          />
        ) : (
          <OnboardingFeetInchesInput
            totalInches={inchesValue}
            minInches={INCHES.min}
            maxInches={INCHES.max}
            syncKey={unit}
            errorMessage="Enter a height from 4 ft 0 in to 8 ft 0 in."
            onChangeInches={(total) => {
              const height = Math.round(inToM(total) * 100) / 100;
              setData((prev) => ({ ...prev, height }));
              markPicked("height");
            }}
            onValidityChange={handleValidityChange}
            onSubmitValid={advance}
          />
        )}
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
});
