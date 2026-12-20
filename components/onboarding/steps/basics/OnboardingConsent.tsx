import HealthConsentDetails from "@/components/account/HealthConsentDetails";
import Button from "@/components/ui/Button";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useAdvance } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

/** Health details need a clear yes before the first question; statistics are a separate, optional one. */
export default function OnboardingConsent() {
  return (
    <OnboardingStep
      title="Can we use your health details?"
      description="Your plan is built from them, so Ripe can't work without them."
    >
      <HealthConsentDetails />
    </OnboardingStep>
  );
}

export function ConsentFooter() {
  const { setData } = useOnboardingContext();
  const advance = useAdvance();
  return (
    <Button
      size="lg"
      onPress={() => {
        setData((prev) => ({ ...prev, healthConsentAt: Date.now() }));
        advance();
      }}
    >
      I agree
    </Button>
  );
}
