import Select from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { experienceFromPushups, PUSHUP_BANDS } from "@/lib/body/assessBody";
import type { ProfileData } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import { DumbbellIcon, FlameIcon, SparklesIcon, TrophyIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

type Band = NonNullable<ProfileData["pushups"]>;

const BANDS: Band[] = [0, 1, 2, 3];
const ICONS = [SparklesIcon, DumbbellIcon, FlameIcon, TrophyIcon];

/**
 * How many push-ups in a row, right now. Years in a gym can be years of
 * chatting; push-ups can be tried on the spot.
 */
export default function OnboardingPushups() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const advance = useAdvanceAfterPick();
  const [a, b, c] = PUSHUP_BANDS[data.sex ?? "male"];
  const labels = [
    t("pushups.range", { low: 0, high: a - 1 }),
    t("pushups.range", { low: a, high: b - 1 }),
    t("pushups.range", { low: b, high: c - 1 }),
    t("pushups.more", { count: c }),
  ];

  return (
    <OnboardingStep title={t("pushups.title")} description={t("pushups.description")} inputLow>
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
