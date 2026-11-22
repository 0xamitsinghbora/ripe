import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useTranslation } from "@/lib/i18n";
import { DumbbellIcon, FlameIcon, ScaleIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";

export default function OnboardingGoal() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();

  const options: SelectOption[] = [
    {
      name: "lose",
      label: t("onboarding.goals.lose"),
      description: t("onboarding.goals.loseDesc"),
      Icon: FlameIcon,
    },
    {
      name: "maintain",
      label: t("onboarding.goals.maintain"),
      description: t("onboarding.goals.maintainDesc"),
      Icon: ScaleIcon,
    },
    {
      name: "gain",
      label: t("onboarding.goals.gain"),
      description: t("onboarding.goals.gainDesc"),
      Icon: DumbbellIcon,
    },
  ];

  const selectedOptions = data.goal ? [data.goal] : [];

  const setSelectedOption = (name: string) => {
    if (name === "lose" || name === "maintain" || name === "gain") {
      const isMetric = data.measurementSystem !== "imperial";
      const currentWeight = data.weight;

      let targetWeight = currentWeight;
      let weightChangeRate = 0;
      let bodyGoal: "lean" | "fit" | "athletic" = "fit";

      if (name === "lose") {
        bodyGoal = "lean";
        const diffKg = isMetric ? 4 : 4.5;
        targetWeight = Math.max(
          30,
          Math.round((currentWeight - diffKg) * 10) / 10
        );
        weightChangeRate = isMetric ? 0.5 : 0.45;
      } else if (name === "maintain") {
        bodyGoal = "fit";
        targetWeight = currentWeight;
        weightChangeRate = 0;
      } else {
        bodyGoal = "athletic";
        const diffKg = isMetric ? 3 : 3.2;
        targetWeight = Math.round((currentWeight + diffKg) * 10) / 10;
        weightChangeRate = isMetric ? 0.25 : 0.23;
      }

      setData((prev) => ({
        ...prev,
        goal: name,
        bodyGoal,
        targetWeight,
        weightChangeRate,
        resistanceTrainingExperience: prev.resistanceTrainingExperience ?? "beginner",
      }));
    }
  };

  return (
    <OnboardingStep title={t("onboarding.goals.title")}>
      <Select
        options={options}
        selectedOptions={selectedOptions}
        onSelectOption={setSelectedOption}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
