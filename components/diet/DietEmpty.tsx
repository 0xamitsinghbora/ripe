import PlanEmptySummary from "@/components/plans/PlanEmptySummary";

type Props = {
  calories: number;
  diet: string;
  allergies: string;
  budget: string;
  onGenerate: () => void;
};

/** No plan yet: what the plan will be based on, and one clear CTA. */
export default function DietEmpty({ calories, diet, allergies, budget, onGenerate }: Props) {
  return (
    <PlanEmptySummary
      title="Your personalised meal plan"
      description="Daily meals built around your calorie target, diet, allergies and grocery budget."
      rows={[
        { title: "Daily calories", value: `${calories.toLocaleString()} kcal` },
        { title: "Diet", value: diet },
        { title: "Allergies", value: allergies },
        { title: "Grocery budget", value: budget },
      ]}
      ctaLabel="Generate meal plan"
      onGenerate={onGenerate}
    />
  );
}
