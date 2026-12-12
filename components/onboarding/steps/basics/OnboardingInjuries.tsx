import Select, { type SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { WORKOUT_INJURIES, type WorkoutInjury } from "@/shared/domain";
import { useTranslation } from "@/lib/i18n";
import { ActivityIcon, CheckIcon, ShieldAlertIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

const NONE = "none";

/**
 * Optional orthopedic joint/injury screening during onboarding (ISS-087).
 * Unlike medical safety gates, injuries never block calorie/goal planning —
 * they only hard-exclude contraindicated movements in the workout engine.
 */
export default function OnboardingInjuries() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const advance = useAdvanceAfterPick();

  const options: (SelectOption & { name: WorkoutInjury | typeof NONE })[] = [
    { name: NONE, label: t("injuries.none"), Icon: CheckIcon },
    ...WORKOUT_INJURIES.map((inj) => ({
      name: inj,
      label: t(`injuries.${inj}`),
      description: t(`injuries.${inj}Desc`),
      Icon: inj === "knee_pain" || inj === "lower_back_injury" ? ShieldAlertIcon : ActivityIcon,
    })),
  ];

  const selected = data.injuries === undefined ? [] : data.injuries.length === 0 ? [NONE] : data.injuries;

  const select = (name: string) => {
    if (name === NONE) {
      setData((prev) => ({ ...prev, injuries: [] }));
      advance();
      return;
    }
    const injury = WORKOUT_INJURIES.find((c) => c === name);
    if (!injury) return;
    setData((prev) => {
      const current = prev.injuries ?? [];
      const toggled = current.includes(injury) ? current.filter((c) => c !== injury) : [...current, injury];
      const injuries = WORKOUT_INJURIES.filter((c) => toggled.includes(c));
      return { ...prev, injuries: injuries.length === 0 ? undefined : injuries };
    });
  };

  return (
    <OnboardingStep title={t("injuries.title")} description={t("injuries.description")} inputLow>
      <Select
        options={options}
        selectedOptions={selected}
        onSelectOption={select}
        multiple
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
