import PlanEmptySummary from "@/components/plans/PlanEmptySummary";
import {
  EQUIP_PRESET_LABELS,
  EXPERIENCE_COPY,
  FOCUS_COPY,
  formatWeeklyDaysShort,
} from "@/components/workout/workoutOptions";
import { useProfile } from "@/lib/db/hooks";
import { activeWorkoutKit } from "@/lib/travel/travelMode";
import { matchingPreset, normalizeEquipment } from "@/lib/workout/workoutEquipment";

type Props = {
  onGenerate: () => void;
};

/** No workout plan yet, as the Diet tab without a meal plan: what it will be based on, and one clear CTA. */
export default function WorkoutEmpty({ onGenerate }: Props) {
  const data = useProfile().data;
  const kit = activeWorkoutKit(data);
  const equipment = normalizeEquipment(kit.equipment);
  const preset = matchingPreset(equipment);
  const experience = data?.resistanceTrainingExperience ?? "beginner";
  const frequency = data?.weeklyWorkouts && data.weeklyWorkouts !== "0" ? data.weeklyWorkouts : "3-5";

  return (
    <PlanEmptySummary
      title="Get a workout plan"
      description="Customized for your lifting experience, training days & fitness goal."
      rows={[
        { title: "Lifting experience", value: EXPERIENCE_COPY[experience].label },
        { title: "Weekly workout days", value: formatWeeklyDaysShort(frequency) },
        { title: "Primary training focus", value: FOCUS_COPY[data?.trainingFocus ?? "hypertrophy"].label },
        ...(kit.equipment
          ? [
              {
                title: "Available equipment",
                value: preset ? EQUIP_PRESET_LABELS[preset] : `${equipment.length} items`,
              },
            ]
          : []),
      ]}
      ctaLabel="Generate plan"
      onGenerate={onGenerate}
    />
  );
}
