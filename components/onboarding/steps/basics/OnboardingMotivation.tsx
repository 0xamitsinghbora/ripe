import Select from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { getMotivations, MOTIVATIONS, type Motivation } from "@/lib/db/types";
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

/** Why they're doing this, as many reasons as apply. Reminders quote them back when they slip. */
export default function OnboardingMotivation() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const selected = getMotivations(data);

  return (
    <OnboardingStep title={t("motivation.title")} description={t("motivation.description")} inputLow>
      <Select
        options={MOTIVATIONS.map((m) => ({
          name: m,
          label: t(`motivation.${m}`),
          description: t(`motivation.${m}Desc`),
          Icon: ICONS[m],
        }))}
        selectedOptions={selected}
        multiple
        onSelectOption={(name) => {
          const motivation = MOTIVATIONS.find((m) => m === name);
          if (!motivation) return;
          setData((prev) => {
            const current = getMotivations(prev);
            const toggled = current.includes(motivation)
              ? current.filter((m) => m !== motivation)
              : [...current, motivation];
            // Kept in list order so the saved reasons don't depend on tap order.
            const motivations = MOTIVATIONS.filter((m) => toggled.includes(m));
            return { ...prev, motivations, motivation: undefined };
          });
        }}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
