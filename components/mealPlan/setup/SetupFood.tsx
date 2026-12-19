import { PlusIcon, XIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import MeatDaysPicker from "@/components/mealPlan/MeatDaysPicker";
import { getRegionOptions } from "@/components/mealPlan/planOptions";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import Chip from "@/components/ui/Chip";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { dietIncludesMeat } from "@/lib/mealPlan/generateMealPlan";
import { mergeAllergies } from "@/lib/mealPlan/planSetup";
import type { PlanAnswers, PlanSetup } from "@/lib/mealPlan/usePlanSetup";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import AvoidFoodsModal from "./AvoidFoodsModal";
import SetupGroup from "@/components/plans/SetupGroup";
import { allergyLabel, capitalised, DIET_SEGMENTS } from "./setupLabels";

/** FD-03: the diet, the cuisine and what never to serve. */
export default function SetupFood({ setup }: { setup: PlanSetup }) {
  const { answers, change, allergies, diet } = setup;
  const { color } = useColors();
  const [isAdding, setIsAdding] = useState(false);
  const regions = getRegionOptions(diet);
  const region = regions.find((option) => option.name === answers.region);

  const dropAllergy = (name: string) => {
    change({
      allergies: answers.allergies.filter((item) => item !== name),
      typedAllergies: mergeAllergies([], answers.typedAllergies)
        .filter((item) => item !== name)
        .join(", "),
    });
  };
  const dropDislike = (name: string) => {
    change({ dislikes: answers.dislikes.filter((item) => item !== name) });
  };
  const never = [
    ...allergies.map((name) => ({ name, label: allergyLabel(name), drop: dropAllergy })),
    ...answers.dislikes
      .filter((name) => !allergies.includes(name))
      .map((name) => ({ name, label: capitalised(name), drop: dropDislike })),
  ];

  return (
    <OnboardingStep title="What do you eat?" description="Your plan only has foods that fit.">
      <SegmentedControl
        size="md"
        options={DIET_SEGMENTS.map((item) => item.label)}
        selectedOption={DIET_SEGMENTS.find((item) => item.key === answers.diet)?.label ?? ""}
        onChange={(label) => {
          change({ diet: DIET_SEGMENTS.find((item) => item.label === label)?.key });
        }}
      />
      {answers.diet && dietIncludesMeat(answers.diet) ? (
        <MeatDaysPicker
          label={answers.diet === "eggetarian" ? "Eggs on" : "Meat on"}
          value={answers.meatDays}
          onChange={(meatDays) => {
            change({ meatDays });
          }}
        />
      ) : null}
      <SetupGroup label="Cuisine" hint={region?.description}>
        <View style={styles.chips}>
          {regions.map((option) => (
            <Chip
              key={option.name}
              label={option.label}
              accessibilityRole="radio"
              selected={option.name === answers.region}
              onPress={() => {
                change({ region: option.name as PlanAnswers["region"] });
              }}
            />
          ))}
        </View>
      </SetupGroup>
      <SetupGroup label="Never give me" hint={never.length === 0 ? "Allergies, and foods you don't like." : undefined}>
        <View style={styles.chips}>
          {never.map(({ name, label, drop }) => (
            <Chip
              key={name}
              label={label}
              selected
              accessibilityRole="button"
              accessibilityLabel={`Remove ${label}`}
              icon={<XIcon size={14} strokeWidth={2.5} color={color("onAccent")} />}
              onPress={() => {
                drop(name);
              }}
            />
          ))}
          <Chip
            label="Add"
            accessibilityRole="button"
            accessibilityLabel="Add a food or allergy"
            icon={<PlusIcon size={14} strokeWidth={2.5} color={color("text")} />}
            onPress={() => {
              setIsAdding(true);
            }}
          />
        </View>
      </SetupGroup>
      <AvoidFoodsModal
        setup={setup}
        visible={isAdding}
        onClose={() => {
          setIsAdding(false);
        }}
      />
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({ chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm } });
