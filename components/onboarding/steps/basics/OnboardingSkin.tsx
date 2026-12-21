import SkinConcernPicker from "@/components/skin/SkinConcernPicker";
import Button from "@/components/ui/Button";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useAdvance, useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

/**
 * Optional skin concerns step right after Safety. "None" saves `[]` and moves
 * on; "Skip" leaves `skinConcerns` as `undefined` and moves on.
 */
export default function OnboardingSkin() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  return (
    <OnboardingStep
      title="Anything you'd like to help your skin with?"
      description="Food can help a little. We'll adjust your plan and give you a simple routine."
    >
      <SkinConcernPicker
        value={data.skinConcerns}
        onChange={(skinConcerns) => {
          setData((prev) => ({ ...prev, skinConcerns }));
        }}
        onNone={advance}
      />
    </OnboardingStep>
  );
}

/** Leaves `skinConcerns` unset (`undefined`) and moves on. Sits above Continue. */
export function SkipSkinButton() {
  const { setData } = useOnboardingContext();
  const advance = useAdvance();

  return (
    <Button
      variant="text"
      onPress={() => {
        setData((prev) => ({ ...prev, skinConcerns: undefined }));
        advance();
      }}
    >
      Skip
    </Button>
  );
}
