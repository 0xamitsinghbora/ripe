import Select from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { DAILY_MOVEMENTS, type DailyMovement } from "@/shared/domain";
import { HammerIcon, LaptopIcon, FootprintsIcon, StoreIcon } from "lucide-react-native";
import { DAILY_MOVEMENT_COPY } from "../../activityOptions";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

const ICONS: Record<DailyMovement, typeof LaptopIcon> = {
  desk: LaptopIcon,
  walking: FootprintsIcon,
  on_feet: StoreIcon,
  manual: HammerIcon,
};

/**
 * The day outside exercise: a job on your feet burns more than a gym hour,
 * and the activity step only counts exercise.
 */
export default function OnboardingDailyMovement() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  return (
    <OnboardingStep
      eyebrow="Daily NEAT"
      eyebrowTone="sleep"
      title="What's your day like?"
      highlight="day"
      highlightTone="sleep"
      description="Apart from exercise. Walking and work burn more than most workouts."
      inputLow
    >
      <Select
        options={DAILY_MOVEMENTS.map((m) => ({
          name: m,
          label: DAILY_MOVEMENT_COPY[m].label,
          description: DAILY_MOVEMENT_COPY[m].desc,
          Icon: ICONS[m],
        }))}
        selectedOptions={data.dailyMovement ? [data.dailyMovement] : []}
        onSelectOption={(name) => {
          const dailyMovement = DAILY_MOVEMENTS.find((m) => m === name);
          if (!dailyMovement) return;
          setData((prev) => ({ ...prev, dailyMovement }));
          advance();
        }}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
