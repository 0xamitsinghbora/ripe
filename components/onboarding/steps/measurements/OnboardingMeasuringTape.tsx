import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { ClockIcon, RulerIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";

const options: SelectOption[] = [
  { name: "yes", label: "Yes, let's measure", Icon: RulerIcon },
  { name: "skip", label: "Skip, remind me later", Icon: ClockIcon },
];

export default function OnboardingMeasuringTape() {
  const { hasMeasuringTape, setHasMeasuringTape } = useOnboardingContext();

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
    <OnboardingStep title="Do you have a measuring tape?">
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
