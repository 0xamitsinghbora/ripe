import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useTranslation } from "@/lib/i18n";
import { MarsIcon, VenusIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

export default function OnboardingSex() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const advance = useAdvanceAfterPick();

  const options: SelectOption[] = [
    { name: "male", label: t("onboarding.sex.male"), Icon: MarsIcon },
    { name: "female", label: t("onboarding.sex.female"), Icon: VenusIcon },
  ];

  const selectedOptions = data.sex ? [data.sex] : [];
  const setSelectedOption = (name: string) => {
    if (name === "male" || name === "female") {
      setData((prev) => ({ ...prev, sex: name }));
      advance();
    }
  };

  return (
    <OnboardingStep title={t("onboarding.sex.title")} inputLow>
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
