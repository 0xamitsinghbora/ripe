import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { MarsIcon, VenusIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

export default function OnboardingSex() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  const options: SelectOption[] = [
    { name: "male", label: "Male", Icon: MarsIcon },
    { name: "female", label: "Female", Icon: VenusIcon },
  ];

  const selectedOptions = data.sex ? [data.sex] : [];
  const setSelectedOption = (name: string) => {
    if (name === "male" || name === "female") {
      setData((prev) => ({ ...prev, sex: name }));
      advance();
    }
  };

  return (
    <OnboardingStep
      eyebrow="About you"
      title="What's your sex?"
      highlight="sex"
      highlightTone="accent"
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
