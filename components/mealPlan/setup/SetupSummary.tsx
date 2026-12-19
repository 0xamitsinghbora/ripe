import { getRegionOptions } from "@/components/mealPlan/planOptions";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { getBudgetLabel, getDietaryPreferenceLabel } from "@/lib/mealPlan/labels";
import type { PlanSetup } from "@/lib/mealPlan/usePlanSetup";
import { allergyLabel, capitalised, PATTERN_LABELS } from "./setupLabels";

type Props = { setup: PlanSetup; onOpen: (step: number) => void };

/** The answers of the last plan on one screen, each a tap from being changed. */
export default function SetupSummary({ setup, onOpen }: Props) {
  const { answers, allergies, diet, request } = setup;
  const region = getRegionOptions(diet).find((option) => option.name === answers.region)?.label;
  const never = [...allergies.map(allergyLabel), ...answers.dislikes.map(capitalised)];
  const { weekday } = answers.cookingMinutes;
  const tools = answers.appliances.length;
  const rows = [
    {
      title: "Meals",
      value: [PATTERN_LABELS[answers.pattern], request.profile?.skipBreakfast ? "no breakfast" : ""],
    },
    {
      title: "Food",
      value: [getDietaryPreferenceLabel(diet), region, never.length > 0 ? `never ${never.join(", ")}` : ""],
    },
    {
      title: "Kitchen",
      value: [weekday ? `${weekday} min on weekdays` : "No time limit", tools === 1 ? `${tools} appliance` : `${tools} appliances`],
    },
    { title: "Budget", value: [getBudgetLabel(request.monthlyBudget)] },
  ];
  return (
    <OnboardingStep title="Your plan settings" description="Change anything, or make a new week with the same settings.">
      <ListSection>
        {rows.map((row, step) => (
          <ListRow
            key={row.title}
            title={row.title}
            subtitle={row.value.filter(Boolean).join(" · ")}
            onPress={() => {
              onOpen(step);
            }}
          />
        ))}
      </ListSection>
    </OnboardingStep>
  );
}
