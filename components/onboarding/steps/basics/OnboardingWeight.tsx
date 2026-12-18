import { useCallback, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { space } from "@/lib/ui/tokens";
import { kgToLbs, lbsToKg } from "@/lib/units/conversions";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { clamp, round1 } from "@/shared/math";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import { OnboardingNumberInput } from "../../OnboardingNumberInput";
import OnboardingStep from "../../OnboardingStep";

const KG = { min: 30, max: 300 };
const LBS = { min: 70, max: 700 };

/** Where the input starts before they pick: the country's typical weight. */
function startingWeight(sex: "male" | "female" | undefined) {
  const { defaultWeight } = getUserLocaleInfo();
  return sex === "female" ? defaultWeight - 10 : defaultWeight;
}

/**
 * Weight in the thumb zone: unit toggle above a big, bold numeric stepper card
 * that opens the decimal pad on tap. The unit chosen here is the one the app
 * shows weights in.
 */
export default function OnboardingWeight() {
  const { data, setData, picked, markPicked, setHasInvalidInput } = useOnboardingContext();
  const advance = useAdvanceAfterPick();
  const isMetric = data.measurementSystem !== "imperial";
  const limits = isMetric ? KG : LBS;
  const unit = isMetric ? "kg" : "lbs";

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

  // Save the starting weight on arrival so Next accepts what is shown.
  useEffect(() => {
    if (picked.weight) return;
    const weight = isMetric ? shown : lbsToKg(shown);
    setData((prev) => ({ ...prev, weight, targetWeight: weight, weighedAt: undefined }));
    markPicked("weight");
  }, [picked.weight, isMetric, shown, setData, markPicked]);

  const handleValidityChange = useCallback(
    (valid: boolean) => {
      setHasInvalidInput(!valid);
    },
    [setHasInvalidInput],
  );

  const kgLabel = "Kilograms";
  const lbsLabel = "Pounds";

  return (
    <OnboardingStep
      eyebrow="Body metrics"
      eyebrowTone="diet"
      title="How much do you weigh?"
      highlight="weigh"
      highlightTone="diet"
      inputLow
    >
      <View style={styles.container}>
        <SegmentedControl
          size="md"
          options={[kgLabel, lbsLabel]}
          selectedOption={isMetric ? kgLabel : lbsLabel}
          onChange={(option) => {
            setData((prev) => ({
              ...prev,
              measurementSystem: option === kgLabel ? "metric" : "imperial",
            }));
          }}
        />
        <OnboardingNumberInput
          value={shown}
          min={limits.min}
          max={limits.max}
          unit={unit}
          allowDecimal
          maxLength={6}
          syncKey={unit}
          accessibilityLabel="Type your weight"
          stepDownLabel="Decrease weight"
          stepUpLabel="Increase weight"
          errorMessage={`Enter a weight from ${limits.min} to ${limits.max} ${unit}.`}
          onChangeValue={save}
          onValidityChange={handleValidityChange}
          onSubmitValid={advance}
        />
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
});
