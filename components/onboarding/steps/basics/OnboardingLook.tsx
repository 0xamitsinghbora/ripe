import LookGrid from "@/components/body/LookGrid";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { getCurrentLook } from "@/lib/body/assessBody";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

/**
 * The user points at the body closest to theirs. Nothing is preselected: a
 * guess accepted by pressing Next would not tell us anything new.
 */
export default function OnboardingLook() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  return (
    <OnboardingStep
      eyebrow="Current build"
      eyebrowTone="accent"
      title="Which body looks most like yours?"
      description="Tap the closest one."
      fill
    >
      <LookGrid
        data={data}
        selected={getCurrentLook(data)}
        onSelect={(key) => {
          setData((prev) => ({ ...prev, look: { key, weight: prev.weight } }));
          advance();
        }}
      />
    </OnboardingStep>
  );
}
