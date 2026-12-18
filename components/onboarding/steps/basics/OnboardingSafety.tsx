import Select, { type SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import {
  activeLifestyleConditions,
  LIFESTYLE_CALIBRATION_DAYS,
  LIFESTYLE_CONDITIONS,
  LIFESTYLE_MAX_DEFICIT_RATIO,
  type LifestyleCondition,
} from "@/shared/domain";
import { LIFESTYLE_FIBER_PER_1000_KCAL } from "@/shared/plans/nutrients";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";
import { ActivityIcon, CheckIcon, DropletIcon, HeartPulseIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

const NONE = "none";

/**
 * Optional health conditions that soften calorie cuts, boost fibre & low-GI
 * meals, and widen check-in windows. "None of these" clears them and moves on.
 */
export default function OnboardingSafety() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  const options: (SelectOption & { name: LifestyleCondition | typeof NONE })[] = [
    { name: NONE, label: "None of these", Icon: CheckIcon },
    ...(data.sex === "female"
      ? [{ name: "pcos" as const, label: "PCOS / PCOD", description: `Gentle cut, lower-GI Indian staples, and ≥${LIFESTYLE_CALIBRATION_DAYS}-day calibration windows.`, Icon: ActivityIcon }]
      : []),
    {
      name: "hypothyroidism",
      label: "Hypothyroidism",
      description: "Steady pacing; no crash cuts.",
      Icon: HeartPulseIcon,
    },
    {
      name: "prediabetes",
      label: "Prediabetes",
      description: `Higher fibre (≥${LIFESTYLE_FIBER_PER_1000_KCAL} g / 1,000 kcal) with protein-paired carbs.`,
      Icon: DropletIcon,
    },
  ];
  const active = activeLifestyleConditions(data);
  const selected = data.lifestyleConditions === undefined ? [] : active.length === 0 ? [NONE] : active;

  const select = (name: string) => {
    if (name === NONE) {
      setData((prev) => ({ ...prev, lifestyleConditions: [] }));
      advance();
      return;
    }
    const cond = LIFESTYLE_CONDITIONS.find((c) => c === name);
    if (!cond) return;
    setData((prev) => ({ ...prev, lifestyleConditions: toggleInOrder(LIFESTYLE_CONDITIONS, prev.lifestyleConditions, cond) }));
  };

  return (
    <OnboardingStep
      eyebrow="Health profile"
      eyebrowTone="recovery"
      title="Does any of this apply to you?"
      highlight="apply"
      highlightTone="recovery"
      description={`These don’t stop your plan — Ripe softens cuts to ≤${LIFESTYLE_MAX_DEFICIT_RATIO * 100}%, boosts fibre & low-GI meals, and widens check-in windows.`}
      inputLow
    >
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
