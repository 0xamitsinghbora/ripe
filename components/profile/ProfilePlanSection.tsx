import SettingsGroup from "@/components/settings/SettingsGroup";
import SettingsItem from "@/components/settings/SettingsItem";
import { useTranslation } from "@/lib/i18n";
import type { Profile } from "@/shared/domain";
import { Href, Link } from "expo-router";
import {
  CalendarHeartIcon,
  RulerIcon,
  TargetIcon,
} from "lucide-react-native";

type Props = {
  profile: Profile;
  cycleEnabled: boolean;
  hidesBodyNumbers: boolean;
};

/**
 * Plan & routine configuration group (tape, cycle, and goal).
 */
export default function ProfilePlanSection({
  profile,
  cycleEnabled,
  hidesBodyNumbers,
}: Props) {
  const { t } = useTranslation();
  const data = profile.data;

  return (
    <SettingsGroup title={t("profile.sections.plan")}>
      {!hidesBodyNumbers ? (
        <Link href={"/app/(settings)/tape" as Href} asChild>
          <SettingsItem text={t("measure.accurate")} Icon={RulerIcon} />
        </Link>
      ) : null}
      {/* Opt-in and on this phone only: reads a weight jump around a period as water (ISS-031). */}
      {data?.sex === "female" && !hidesBodyNumbers ? (
        <Link href={"/app/(settings)/cycle" as Href} asChild>
          <SettingsItem
            text={t("cycle.menuTitle")}
            Icon={CalendarHeartIcon}
            rightText={
              data.menopauseStage
                ? t(`cycle.stage.${data.menopauseStage}`)
                : cycleEnabled
                  ? t("cycle.on")
                  : undefined
            }
          />
        </Link>
      ) : null}
      {/* Kept behind every gate: "A health condition" is where a wrong answer is fixed. */}
      <Link href="/app/(settings)/generateMacroTargets" asChild>
        <SettingsItem text={t("settings.changeGoal")} Icon={TargetIcon} />
      </Link>
    </SettingsGroup>
  );
}
