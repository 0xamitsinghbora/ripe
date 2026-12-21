import { StyleSheet, View } from "react-native";
import Choice from "@/components/ui/Choice";
import InjuryPicker from "@/components/workout/setup/InjuryPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { space } from "@/lib/ui/tokens";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

/**
 * Joints that hurt. Unlike the health check, these never change the calories
 * or the goal: they only keep exercises that stress them out of the workouts.
 */
export default function OnboardingInjuries() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();
  const noneSelected = data.injuries?.length === 0;
  return (
    <OnboardingStep
      title="Any joint pain or injuries?"
      description="We'll leave out exercises that stress them and use safer ones."
    >
      <View style={styles.list}>
        <Choice
          title="No joint pain or injuries"
          selected={noneSelected}
          onPress={() => {
            setData((prev) => ({ ...prev, injuries: [] }));
            advance();
          }}
        />
        <InjuryPicker
          value={data.injuries ?? []}
          onChange={(injuries) => {
            setData((prev) => ({ ...prev, injuries: injuries.length === 0 ? undefined : injuries }));
          }}
        />
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
});
