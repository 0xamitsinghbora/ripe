import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { ClockIcon, RulerIcon } from "lucide-react-native";
import { useTranslation } from "@/lib/i18n";
import OnboardingStep from "../../OnboardingStep";

const options: SelectOption[] = [
  { name: "yes", label: "yes", Icon: RulerIcon },
  { name: "skip", label: "skip", Icon: ClockIcon },
];

export default function OnboardingMeasuringTape() {
  const { hasMeasuringTape, setHasMeasuringTape } = useOnboardingContext();
  const { t } = useTranslation();

  const selectedOptions = hasMeasuringTape === true
    ? ["yes"]
    : hasMeasuringTape === false
      ? ["skip"]
      : [];

  const setSelectedOption = (name: string) => {
    if (name === "yes") {
      setHasMeasuringTape(true);
    } else if (name === "skip") {
      setHasMeasuringTape(false);
    }
  };

  return (
    <OnboardingStep title={t("measure.tapeTitle")}>
      <Select
        options={options.map((o) => ({ ...o, label: t(`measure.tape.${o.name}`) }))}
        selectedOptions={selectedOptions}
        onSelectOption={setSelectedOption}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
