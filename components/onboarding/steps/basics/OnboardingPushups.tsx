import Select from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { experienceFromPushups, PUSHUP_BANDS } from "@/lib/body/assessBody";
import type { ProfileData } from "@/shared/domain";
import { DumbbellIcon, FlameIcon, TrophyIcon, ZapIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

type Band = NonNullable<ProfileData["pushups"]>;

const BANDS: Band[] = [0, 1, 2, 3];
const ICONS = [ZapIcon, DumbbellIcon, FlameIcon, TrophyIcon];

/**
 * How many push-ups in a row, right now. Years in a gym can be years of
 * chatting; push-ups can be tried on the spot.
 */
export default function OnboardingPushups() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();
  const [a, b, c] = PUSHUP_BANDS[data.sex ?? "male"];
  const labels = [
    `0–${a - 1}`,
    `${a}–${b - 1}`,
    `${b}–${c - 1}`,
    `${c} or more`,
  ];

  return (
    <OnboardingStep
      eyebrow="Baseline strength"
      eyebrowTone="workout"
      title="How many push-ups can you do in a row?"
      highlight="push-ups"
      highlightTone="workout"
      description="Proper ones, no rest. Not sure? Try now, we'll wait."
      inputLow
    >
      <Select
        options={BANDS.map((band) => ({
          name: String(band),
          label: labels[band],
          Icon: ICONS[band],
        }))}
        selectedOptions={data.pushups === undefined ? [] : [String(data.pushups)]}
        onSelectOption={(name) => {
          const band = BANDS.find((b) => String(b) === name);
          if (band === undefined) return;
          setData((prev) => ({
            ...prev,
            pushups: band,
            resistanceTrainingExperience: experienceFromPushups(band),
          }));
          advance();
        }}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
