import { InfoIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Choice from "@/components/ui/Choice";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { space } from "@/lib/ui/tokens";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";
import {
  activeLifestyleConditions,
  LIFESTYLE_CONDITIONS,
  MATERNITY_STAGES,
  maternityOf,
  type LifestyleCondition,
  type MaternityStage,
} from "@/shared/domain";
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

const MATERNITY_COPY: Record<MaternityStage, { label: string; desc: string }> = {
  pregnant: { label: "I'm pregnant", desc: "No weight loss, and no calorie cuts" },
  breastfeeding: { label: "I'm breastfeeding", desc: "No weight loss, and no calorie cuts" },
};

/**
 * Optional health conditions that soften calorie cuts, boost fibre & low-GI
 * meals, and widen check-in windows. Pregnant or breastfeeding rules out weight
 * loss. "None of these" clears them and moves on.
 */
export default function OnboardingSafety() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();
  const active = activeLifestyleConditions(data);
  const maternity = maternityOf(data);
  const offered = LIFESTYLE_CONDITIONS.filter((c) => c !== "pcos" || data.sex === "female");

  return (
    <OnboardingStep title="Does any of this apply to you?" description="These don't stop your plan. They make it gentler.">
      <View style={styles.container}>
        <ChoiceList>
          <Choice
            title="None of these"
            selected={data.lifestyleConditions !== undefined && active.length === 0 && !maternity}
            onPress={() => {
              setData((prev) => ({ ...prev, lifestyleConditions: [], maternity: undefined }));
              advance();
            }}
          />
          {(data.sex === "female" ? MATERNITY_STAGES : []).map((stage) => (
            <Choice
              key={stage}
              title={MATERNITY_COPY[stage].label}
              subtitle={MATERNITY_COPY[stage].desc}
              selected={maternity === stage}
              onPress={() => {
                setData((prev) => ({
                  ...prev,
                  maternity: prev.maternity === stage ? undefined : stage,
                  // Saving calories for Saturday would cut the weekdays.
                  weekendBanking: false,
                  lifestyleConditions: prev.lifestyleConditions ?? [],
                }));
              }}
            />
          ))}
        </ChoiceList>
        <View style={styles.group}>
          <Text variant="caption" weight="700" tone="textSecondary">
            Health conditions (pick any that apply)
          </Text>
          <ChoiceList multi>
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
        </View>
        <OnboardingNote icon={InfoIcon}>
          {maternity
            ? "Ripe is not medical advice. Ask your doctor how much to eat, which foods to avoid and which exercise is safe for you."
            : "Ripe is not medical advice. If something worries you, ask your doctor first."}
        </OnboardingNote>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.md },
  group: { gap: space.xs },
});
