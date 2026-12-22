import PushupCounter from "@/components/workout/setup/PushupCounter";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { experienceFromPushups } from "@/shared/body/assessBody";
import { maternityOf } from "@/shared/domain";
import OnboardingStep from "../../OnboardingStep";

/**
 * How many push-ups in a row, right now. Years in a gym can be years of
 * chatting; push-ups can be tried on the spot. Only the band is saved.
 */
export default function OnboardingPushups() {
  const { data, setData } = useOnboardingContext();
  return (
    <OnboardingStep
      title="How many push-ups can you do in a row?"
      description={
        maternityOf(data)
          ? "Your best guess is fine. Don't test it now."
          : "Full push-ups on your toes, no rest. Zero is totally fine."
      }
    >
      <PushupCounter
        sex={data.sex ?? "male"}
        value={data.pushups}
        onChange={(band) => {
          setData((prev) => ({ ...prev, pushups: band, resistanceTrainingExperience: experienceFromPushups(band) }));
        }}
      />
    </OnboardingStep>
  );
}
