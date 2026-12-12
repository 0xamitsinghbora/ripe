import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useTranslation } from "@/lib/i18n";
import { ArmchairIcon, BikeIcon, FootprintsIcon, KayakIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

export default function OnboardingActivityLevel() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const advance = useAdvanceAfterPick();

  const options: SelectOption[] = [
    {
      name: "sedentary",
      label: t("onboarding.activityLevel.sedentary"),
      description: t("onboarding.activityLevel.sedentaryDesc"),
      Icon: ArmchairIcon,
    },
    {
      name: "lightly_active",
      label: t("onboarding.activityLevel.lightlyActive"),
      description: t("onboarding.activityLevel.lightlyActiveDesc"),
      Icon: FootprintsIcon,
    },
    {
      name: "moderately_active",
      label: t("onboarding.activityLevel.moderatelyActive"),
      description: t("onboarding.activityLevel.moderatelyActiveDesc"),
      Icon: BikeIcon,
    },
    {
      name: "very_active",
      label: t("onboarding.activityLevel.veryActive"),
      description: t("onboarding.activityLevel.veryActiveDesc"),
      Icon: KayakIcon,
    },
  ];

  const selectedOptions = data.activityLevel ? [data.activityLevel] : [];
  const setSelectedOption = (name: string) => {
    if (
      name === "sedentary" ||
      name === "lightly_active" ||
      name === "moderately_active" ||
      name === "very_active"
    ) {
      setData((prev) => ({ ...prev, activityLevel: name }));
      advance();
    }
  };

  return (
    <OnboardingStep
      title={t("onboarding.activityLevel.title")}
      description={t("onboarding.activityLevel.description")}
      inputLow
    >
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
