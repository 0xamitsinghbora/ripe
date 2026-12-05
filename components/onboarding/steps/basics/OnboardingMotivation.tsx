import Select from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { MOTIVATIONS, type Motivation } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import {
  CalendarHeartIcon,
  DumbbellIcon,
  HeartPulseIcon,
  SparklesIcon,
  SwordsIcon,
  UsersIcon,
} from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";

const ICONS: Record<Motivation, typeof HeartPulseIcon> = {
  health: HeartPulseIcon,
  family: UsersIcon,
  confidence: SparklesIcon,
  strength: DumbbellIcon,
  event: CalendarHeartIcon,
  prove: SwordsIcon,
};

/** Why they're doing this. Reminders quote it back when they slip. */
export default function OnboardingMotivation() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();

  return (
    <OnboardingStep title={t("motivation.title")} description={t("motivation.description")}>
      <Select
        options={MOTIVATIONS.map((m) => ({
          name: m,
          label: t(`motivation.${m}`),
          description: t(`motivation.${m}Desc`),
          Icon: ICONS[m],
        }))}
        selectedOptions={data.motivation ? [data.motivation] : []}
        onSelectOption={(name) => {
          const motivation = MOTIVATIONS.find((m) => m === name);
          if (motivation) setData((prev) => ({ ...prev, motivation }));
        }}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
