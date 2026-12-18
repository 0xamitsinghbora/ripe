import { useCallback, useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { CircleHelpIcon } from "lucide-react-native";
import Select from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { getCurrentTrouser, neutralTrouserSize } from "@/lib/body/assessBody";
import { space } from "@/lib/ui/tokens";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import { OnboardingNumberInput } from "../../OnboardingNumberInput";
import OnboardingStep from "../../OnboardingStep";

/** Trouser waist sizes, inches: every size, odd ones too, up to big sizes. */
const SIZES = {
  male: { min: 24, max: 56 },
  female: { min: 22, max: 52 },
};

const NOT_SURE = "not_sure";

/**
 * Trouser waist size, from memory. It tells fat from muscle where height and
 * weight can't, and needs no tape. "I'm not sure" sits directly below as a
 * full-width option card and moves on.
 */
export default function OnboardingWaist() {
  const { data, setData, picked, markPicked, setHasInvalidInput } = useOnboardingContext();
  const advance = useAdvanceAfterPick();
  const selected = getCurrentTrouser(data);
  const { min, max } = SIZES[data.sex ?? "male"];
  const start = Math.min(max, Math.max(min, neutralTrouserSize(data)));
  const isInRange = selected !== undefined && selected >= min && selected <= max;
  const shown = isInRange ? selected : start;
  const isNotSure = picked.waist === true && data.trouser === undefined;

  // Once, on first arrival: save the starting size unless they already chose
  // "I'm not sure" earlier.
  const savedOnArrival = useRef(false);
  useEffect(() => {
    if (savedOnArrival.current) return;
    savedOnArrival.current = true;
    if (picked.waist) return;
    markPicked("waist");
    if (isInRange) return;
    setData((prev) => ({ ...prev, trouser: { size: start, weight: prev.weight } }));
  }, [isInRange, start, setData, picked.waist, markPicked]);

  const handleValidityChange = useCallback(
    (valid: boolean) => {
      setHasInvalidInput(!valid);
    },
    [setHasInvalidInput],
  );

  return (
    <OnboardingStep
      eyebrow="Body composition"
      eyebrowTone="diet"
      title="What waist size are your jeans or trousers?"
      highlight="waist"
      highlightTone="diet"
      description="The number on the label, like 32. It tells us how much of your weight is fat and how much is muscle."
      inputLow
    >
      <View style={styles.container}>
        <OnboardingNumberInput
          value={shown}
          min={min}
          max={max}
          unit="in"
          maxLength={2}
          muted={isNotSure}
          accessibilityLabel="What waist size are your jeans or trousers?"
          stepDownLabel="Decrease waist size"
          stepUpLabel="Increase waist size"
          errorMessage={`Enter a waist size from ${min} to ${max} inches.`}
          onChangeValue={(size) => {
            setData((prev) => ({ ...prev, trouser: { size, weight: prev.weight } }));
          }}
          onValidityChange={handleValidityChange}
          onSubmitValid={advance}
        />
        <Select
          options={[
            {
              name: NOT_SURE,
              label: "I'm not sure",
              Icon: CircleHelpIcon,
            },
          ]}
          selectedOptions={isNotSure ? [NOT_SURE] : []}
          onSelectOption={() => {
            setData((prev) => ({ ...prev, trouser: undefined }));
            advance();
          }}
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
