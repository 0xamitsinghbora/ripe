import Select, { type SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import type { ProfileData } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import { BabyIcon, CheckIcon, HeartIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";

type Safety = NonNullable<ProfileData["safety"]>;

/** People for whom changing weight could do harm get steady calories instead. */
export default function OnboardingSafety() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();

  const options: (SelectOption & { name: Safety })[] = [
    { name: "none", label: t("safety.none"), Icon: CheckIcon },
    ...(data.sex === "female"
      ? [{ name: "pregnant" as const, label: t("safety.pregnant"), Icon: BabyIcon }]
      : []),
    { name: "eating_disorder", label: t("safety.eatingDisorder"), Icon: HeartIcon },
  ];
  const selected = options.find((o) => o.name === data.safety)?.name;

  const select = (name: string) => {
    const safety = options.find((o) => o.name === name)?.name;
    if (!safety) return;
    setData((prev) =>
      safety === "none"
        ? { ...prev, safety }
        : {
            ...prev,
            safety,
            // The goal screen is skipped, so the plan is set here.
            goal: "maintain",
            targetWeight: prev.weight,
            targetBodyFat: undefined,
            targetMuscle: undefined,
            bodyGoal: undefined,
            goalOption: undefined,
            goalBodyFat: undefined,
            goalExtraMuscle: undefined,
            weightChangeRate: 0,
            phases: [],
            look: undefined,
            energyFactor: undefined,
          },
    );
  };

  return (
    <OnboardingStep title={t("safety.title")}>
      <Select
        options={options}
        selectedOptions={selected ? [selected] : []}
        onSelectOption={select}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
