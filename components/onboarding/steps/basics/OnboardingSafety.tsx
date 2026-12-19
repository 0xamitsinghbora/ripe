import { InfoIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Choice from "@/components/ui/Choice";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { space } from "@/lib/ui/tokens";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";
import { activeLifestyleConditions, LIFESTYLE_CONDITIONS, type LifestyleCondition } from "@/shared/domain";
import ChoiceList from "../../ChoiceList";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingNote from "../../OnboardingNote";
import OnboardingStep from "../../OnboardingStep";

/** Each condition, and what it changes in the plan. */
const COPY: Record<LifestyleCondition, { label: string; desc: string }> = {
  pcos: { label: "PCOS or PCOD", desc: "Steady pace, more fibre, fewer refined carbs" },
  hypothyroidism: { label: "Hypothyroidism", desc: "Steady pacing, no crash cuts" },
  prediabetes: { label: "Prediabetes", desc: "More fibre, and carbs paired with protein" },
};

/**
 * Optional health conditions that soften calorie cuts, boost fibre & low-GI
 * meals, and widen check-in windows. "None of these" clears them and moves on.
 */
export default function OnboardingSafety() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();
  const active = activeLifestyleConditions(data);
  const offered = LIFESTYLE_CONDITIONS.filter((c) => c !== "pcos" || data.sex === "female");

  return (
    <OnboardingStep title="Does any of this apply to you?" description="These don't stop your plan. They make it gentler.">
      <View style={styles.container}>
        <ChoiceList multi>
          <Choice
            multi
            title="None of these"
            selected={data.lifestyleConditions !== undefined && active.length === 0}
            onPress={() => {
              setData((prev) => ({ ...prev, lifestyleConditions: [] }));
              advance();
            }}
          />
          {offered.map((condition) => (
            <Choice
              key={condition}
              multi
              title={COPY[condition].label}
              subtitle={COPY[condition].desc}
              selected={active.includes(condition)}
              onPress={() => {
                setData((prev) => ({
                  ...prev,
                  lifestyleConditions: toggleInOrder(LIFESTYLE_CONDITIONS, prev.lifestyleConditions, condition),
                }));
              }}
            />
          ))}
        </ChoiceList>
        <OnboardingNote icon={InfoIcon}>
          Ripe is not medical advice. If you are pregnant or breastfeeding, ask your doctor before you try to lose weight.
        </OnboardingNote>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.lg },
});
