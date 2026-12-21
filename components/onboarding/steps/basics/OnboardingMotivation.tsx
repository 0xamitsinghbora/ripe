import {
  CalendarIcon,
  DropletsIcon,
  DumbbellIcon,
  FlagIcon,
  HeartIcon,
  StarIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react-native";
import Choice from "@/components/ui/Choice";
import { useOnboardingContext } from "@/context/OnboardingContext";
import type { FamilyKey } from "@/lib/ui/tokens";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";
import { MOTIVATIONS, type Motivation } from "@/shared/domain";
import ChoiceList from "../../ChoiceList";
import OnboardingStep from "../../OnboardingStep";

const MOTIVATION_COPY: Record<
  Motivation,
  { label: string; desc: string; family: FamilyKey | "neutral"; icon: LucideIcon }
> = {
  health: { label: "My health", desc: "Feel better, live longer", family: "fiber", icon: HeartIcon },
  family: { label: "My family", desc: "Keep up with the people I love", family: "water", icon: UsersIcon },
  confidence: { label: "Confidence", desc: "Like what I see in the mirror", family: "protein", icon: StarIcon },
  strength: { label: "To get strong", desc: "Lift more, move better", family: "train", icon: DumbbellIcon },
  skin: { label: "Clearer skin", desc: "Food and a simple routine", family: "neutral", icon: DropletsIcon },
  event: { label: "A big day", desc: "A wedding, a trip, an event", family: "carbs", icon: CalendarIcon },
  prove: { label: "To prove something", desc: "Mostly to myself", family: "neutral", icon: FlagIcon },
};

/** Why they're doing this, as many reasons as apply. Reminders quote them back when they slip. */
export default function OnboardingMotivation() {
  const { data, setData } = useOnboardingContext();

  return (
    <OnboardingStep title="Why are you really doing this?" description="Pick all that apply. On hard days we'll remind you.">
      <ChoiceList multi>
        {MOTIVATIONS.map((m) => (
          <Choice
            key={m}
            multi
            title={MOTIVATION_COPY[m].label}
            subtitle={MOTIVATION_COPY[m].desc}
            family={MOTIVATION_COPY[m].family}
            icon={MOTIVATION_COPY[m].icon}
            selected={(data.motivations ?? []).includes(m)}
            onPress={() => {
              setData((prev) => ({ ...prev, motivations: toggleInOrder(MOTIVATIONS, prev.motivations, m) }));
            }}
          />
        ))}
      </ChoiceList>
    </OnboardingStep>
  );
}
