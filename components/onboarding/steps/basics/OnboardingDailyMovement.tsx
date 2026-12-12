import Select from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { DAILY_MOVEMENTS, type DailyMovement } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import { HammerIcon, LaptopIcon, FootprintsIcon, StoreIcon } from "lucide-react-native";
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
  const { t } = useTranslation();
  const advance = useAdvanceAfterPick();

  return (
    <OnboardingStep title={t("dailyMovement.title")} description={t("dailyMovement.description")} inputLow>
      <Select
        options={DAILY_MOVEMENTS.map((m) => ({
          name: m,
          label: t(`dailyMovement.${m}`),
          description: t(`dailyMovement.${m}Desc`),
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
