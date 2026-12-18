import Select from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { MOTIVATIONS, type Motivation } from "@/shared/domain";
import {
  AwardIcon,
  CalendarHeartIcon,
  DumbbellIcon,
  HeartPulseIcon,
  SwordsIcon,
  UsersIcon,
} from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";

const ICONS: Record<Motivation, typeof HeartPulseIcon> = {
  health: HeartPulseIcon,
  family: UsersIcon,
  confidence: AwardIcon,
  strength: DumbbellIcon,
  event: CalendarHeartIcon,
  prove: SwordsIcon,
};

const MOTIVATION_COPY: Record<Motivation, { label: string; desc: string }> = {
  health: {
    label: "My health",
    desc: "Sugar, BP, cholesterol: I want my reports clean",
  },
  family: {
    label: "My family",
    desc: "I want to be around, and keep up, for the people I love",
  },
  confidence: {
    label: "Confidence",
    desc: "I want to like what I see in the mirror",
  },
  strength: {
    label: "To get strong",
    desc: "I want to be capable, not just smaller",
  },
  event: {
    label: "A big day",
    desc: "A wedding, a trip, a reunion: I have a date",
  },
  prove: {
    label: "To prove something",
    desc: "To myself, or to someone who doubted me",
  },
};

/** Why they're doing this, as many reasons as apply. Reminders quote them back when they slip. */
export default function OnboardingMotivation() {
  const { data, setData } = useOnboardingContext();
  const selected = data.motivations ?? [];

  return (
    <OnboardingStep
      eyebrow="Motivation"
      eyebrowTone="diet"
      title="Why are you really doing this?"
      highlight="doing this"
      highlightTone="diet"
      description="Be honest, and pick all that apply. On the days you want to quit, we'll remind you."
      inputLow
    >
      <Select
        options={MOTIVATIONS.map((m) => ({
          name: m,
          label: MOTIVATION_COPY[m].label,
          description: MOTIVATION_COPY[m].desc,
          Icon: ICONS[m],
        }))}
        selectedOptions={selected}
        multiple
        onSelectOption={(name) => {
          const motivation = MOTIVATIONS.find((m) => m === name);
          if (!motivation) return;
          setData((prev) => ({ ...prev, motivations: toggleInOrder(MOTIVATIONS, prev.motivations, motivation) }));
        }}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
