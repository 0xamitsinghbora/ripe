import { useCallback, useEffect } from "react";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { birthDateForYear, birthYearRange } from "@/lib/body/birthYear";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import { OnboardingNumberInput } from "../../OnboardingNumberInput";
import OnboardingStep from "../../OnboardingStep";

/**
 * Birth year only: age is all the plan needs. Opens on a typical year (saved
 * straight away) in the thumb zone so the user can tap to type a 4-digit year
 * or tap − / + to adjust.
 */
export default function OnboardingBirthDate() {
  const { data, setData, picked, markPicked, setHasInvalidInput } = useOnboardingContext();
  const advance = useAdvanceAfterPick();
  const { years, start } = birthYearRange();
  const earliest = years[0];
  const latest = years[years.length - 1];

  const savedYear = new Date(data.birthDate).getFullYear();
  const shownYear = picked.birthYear && years.includes(savedYear) ? savedYear : start;

  // Save the starting year on arrival so Next accepts what is shown.
  useEffect(() => {
    if (picked.birthYear && years.includes(savedYear)) return;
    setData((prev) => ({ ...prev, birthDate: birthDateForYear(start) }));
    markPicked("birthYear");
  }, [picked.birthYear, savedYear, years, start, setData, markPicked]);

  const handleValidityChange = useCallback(
    (valid: boolean) => {
      setHasInvalidInput(!valid);
    },
    [setHasInvalidInput],
  );

  return (
    <OnboardingStep
      eyebrow="Age"
      title="What year were you born?"
      highlight="born"
      highlightTone="accent"
      description="Your age changes how many calories you burn."
      inputLow
    >
      <OnboardingNumberInput
        value={shownYear}
        min={earliest}
        max={latest}
        maxLength={4}
        accessibilityLabel="What year were you born?"
        stepDownLabel="Previous birth year"
        stepUpLabel="Next birth year"
        errorMessage={`Enter a year from ${earliest} to ${latest}. Ripe is for adults, 18 and over.`}
        hintText="Tap year to type, or use − / + · 18 and over"
        onChangeValue={(year) => {
          if (!years.includes(year)) return;
          setData((prev) => ({ ...prev, birthDate: birthDateForYear(year) }));
          markPicked("birthYear");
        }}
        onValidityChange={handleValidityChange}
        onSubmitValid={advance}
      />
    </OnboardingStep>
  );
}
