import LookGrid from "@/components/body/LookGrid";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { getCurrentLook } from "@/shared/body/assessBody";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

/**
 * The user points at the body closest to theirs. Nothing is preselected: a
 * guess accepted by pressing Continue would not tell us anything new.
 */
export default function OnboardingLook() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  return (
    <OnboardingStep title="Which shape looks most like yours?" description="Just the closest one.">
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
