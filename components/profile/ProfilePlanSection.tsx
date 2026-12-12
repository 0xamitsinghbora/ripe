import SettingsGroup from "@/components/settings/SettingsGroup";
import SettingsItem from "@/components/settings/SettingsItem";
import { useTranslation } from "@/lib/i18n";
import { splitOf } from "@/lib/nutrition/macroSplit";
import type { Profile } from "@/shared/domain";
import { Href, Link } from "expo-router";
import {
  ActivityIcon,
  CalendarHeartIcon,
  DumbbellIcon,
  PieChartIcon,
  PlaneIcon,
  RulerIcon,
  TargetIcon,
  UsersIcon,
  UtensilsIcon,
} from "lucide-react-native";

type Props = {
  profile: Profile;
  cycleEnabled: boolean;
  hidesBodyNumbers: boolean;
  hidesTargets: boolean;
  onOpenWorkoutSetup: () => void;
  onOpenPhysique: () => void;
  onOpenTravel: () => void;
};

/**
 * Plan & routine configuration group (workout, physique, meal plan, household,
 * travel, tape, cycle, goal, and macro split).
 */
export default function ProfilePlanSection({
  profile,
  cycleEnabled,
  hidesBodyNumbers,
  hidesTargets,
  onOpenWorkoutSetup,
  onOpenPhysique,
  onOpenTravel,
}: Props) {
  const { t } = useTranslation();
  const data = profile.data;
  const split = splitOf(profile.targets);

  return (
    <SettingsGroup title={t("profile.sections.plan")}>
      <SettingsItem
        text={t("settings.workoutRoutine")}
        Icon={DumbbellIcon}
        onPress={onOpenWorkoutSetup}
      />
      {!hidesBodyNumbers ? (
        <SettingsItem
          text={t("settings.physique")}
          Icon={ActivityIcon}
          onPress={onOpenPhysique}
        />
      ) : null}
      {!hidesTargets ? (
        <Link href={"/app/(mealPlan)" as Href} asChild>
          <SettingsItem text={t("settings.mealPlanDiet")} Icon={UtensilsIcon} />
        </Link>
      ) : null}
      {!hidesTargets ? (
        <Link href={"/app/(settings)/household" as Href} asChild>
          <SettingsItem
            text={t("household.title")}
            Icon={UsersIcon}
            rightText={
              data?.household?.enabled
                ? (data.household.partner?.name ?? t("cycle.on"))
                : undefined
            }
          />
        </Link>
      ) : null}
      {!hidesTargets ? (
        <SettingsItem
          text={t("travel.title")}
          Icon={PlaneIcon}
          rightText={data?.travel?.active ? t("cycle.on") : undefined}
          onPress={onOpenTravel}
        />
      ) : null}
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
      {!hidesTargets ? (
        <Link href={"/app/(settings)/macroSplit" as Href} asChild>
          <SettingsItem
            text={t("macroSplit.title")}
            Icon={PieChartIcon}
            rightText={
              profile.macroSplit
                ? `${split.protein}/${split.fat}/${split.carbs}`
                : t("macroSplit.planDefault")
            }
          />
        </Link>
      ) : null}
    </SettingsGroup>
  );
}
