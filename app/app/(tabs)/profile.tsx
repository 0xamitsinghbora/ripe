import React, { useMemo, useState } from "react";
import SettingsGroup from "@/components/settings/SettingsGroup";
import SettingsItem from "@/components/settings/SettingsItem";
import TrendCard from "@/components/workout/charts/TrendCard";
import useCheckIn from "@/lib/nutrition/useCheckIn";
import BodyweightOverview from "@/components/workout/exercises/bodyweight/BodyweightOverview";
import LogWeightModal from "@/components/weight/LogWeightModal";
import Button from "@/components/ui/Button";
import useCalorieBuckets from "@/lib/nutrition/useCalorieBuckets";
import useMacroBuckets from "@/lib/nutrition/useMacroBuckets";
import { lookup } from "@/lib/workout/utils/safeAccess";
import { rangeSeries } from "@/lib/workout/chart/rangeSeries";
import AlertDialog from "@/components/ui/AlertDialog";
import ListRow from "@/components/ui/ListRow";
import Surface from "@/components/ui/Surface";
import SafeArea from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { accountLabel, useAccount } from "@/lib/account/account";
import { useSubscription } from "@/lib/subscription/subscription";
import { resetProfile } from "@/lib/db/repositories/profileRepository";
import { resetMeals } from "@/lib/db/repositories/mealRepository";
import { resetPlanLog } from "@/lib/db/repositories/planLogRepository";
import { resetRecipes } from "@/lib/db/repositories/recipeRepository";
import { resetFavouriteFoods } from "@/lib/db/repositories/foodShortcutsRepository";
import { clearChecked } from "@/lib/mealPlan/shoppingChecked";
import { resetMealRecipes } from "@/lib/mealPlan/mealRecipes";
import { splitOf } from "@/lib/nutrition/macroSplit";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
import {
  formatHeight,
  formatWeight,
  formatMeasurement,
} from "@/lib/units/localization";
import { getCountryByCode } from "@/lib/units/countries";
import { Href, Link, useRouter } from "expo-router";
import {
  BellIcon,
  DumbbellIcon,
  GlobeIcon,
  HeartPulseIcon,
  MessageSquareIcon,
  ChartPieIcon,
  PaletteIcon,
  PieChartIcon,
  RulerIcon,
  ScaleIcon,
  CircleUserIcon,
  SparklesIcon,
  Trash2Icon,
  UserRoundIcon,
  UtensilsIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslation, SUPPORTED_LANGUAGES } from "@/lib/i18n";
import WorkoutSetupModal from "@/components/workout/WorkoutSetupModal";
import PhysiqueInspectionModal from "@/components/body/PhysiqueInspectionModal";
import assessBody from "@/lib/body/assessBody";
import { getTargetBfRange, BodyGoal } from "@/lib/nutrition/bodyGoal";
import getAge from "@/lib/utils/getAge";
import {
  getDietaryPreferenceLabel,
  getCulinaryMeta,
  CulinaryPreference,
} from "@/lib/mealPlan/labels";
import {
  calculateBmi,
  getBmiClassification,
} from "@/lib/units/healthStandards";

const EXP_KEYS: Record<string, string> = {
  none: "profile.exp.none",
  beginner: "profile.exp.beginner",
  intermediate: "profile.exp.intermediate",
  advanced: "profile.exp.advanced",
};

const formatKcal = (v: number) => Math.round(v).toLocaleString();

function ProfileRow({ label, value }: { label: string; value: string }) {
  return <ListRow title={label} value={value} />;
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <Surface padding="md" style={styles.statTile}>
      <Text variant="headline" numeric numberOfLines={1}>
        {value}
      </Text>
      <Text variant="caption" tone="textSecondary" numberOfLines={1}>
        {label}
      </Text>
    </Surface>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const { color } = useColors();
  const profile = useProfile();
  const split = splitOf(profile.targets);
  const data = profile.data;
  const { t, language, preference, systemLanguage } = useTranslation();
  const account = useAccount();
  const subscription = useSubscription();

  const [workoutModalVisible, setWorkoutModalVisible] = useState(false);
  const [physiqueModalVisible, setPhysiqueModalVisible] = useState(false);

  const handleResetData = () => {
    resetMeals();
    resetPlanLog();
    resetRecipes();
    resetFavouriteFoods();
    clearChecked();
    resetMealRecipes();
    resetProfile();
    if (router.canDismiss()) router.dismissAll();
    router.replace("/onboarding");
  };

  const age = data ? getAge(new Date(data.birthDate)) : 25;
  const sex = data?.sex ?? "male";
  const body = data ? assessBody(data) : undefined;
  const currentBf = body?.bodyFat ?? 18;

  const bodyGoalKey = (data?.bodyGoal ?? "fit") as BodyGoal;
  const targetBfRange = getTargetBfRange(bodyGoalKey, sex);
  const targetBf = (targetBfRange.min + targetBfRange.max) / 2;

  const activityLabels: Record<string, string> = {
    sedentary: t("onboarding.activityLevel.sedentary"),
    lightly_active: t("onboarding.activityLevel.lightlyActive"),
    moderately_active: t("onboarding.activityLevel.moderatelyActive"),
    very_active: t("onboarding.activityLevel.veryActive"),
  };

  const goalLabels: Record<string, string> = {
    lose: t("profile.fatLoss"),
    maintain: t("profile.maintenance"),
    gain: t("profile.muscleGain"),
  };

  const { trendWeight } = useCheckIn();
  const bmi = data ? calculateBmi(trendWeight ?? data.weight, data.height) : 0;

  const [weightModalVisible, setWeightModalVisible] = useState(false);
  const calorieBuckets = useCalorieBuckets();
  const calorieSeries = useMemo(() => rangeSeries("1M", calorieBuckets), [calorieBuckets]);
  const proteinBuckets = useMacroBuckets("protein");
  const proteinSeries = useMemo(() => rangeSeries("1M", proteinBuckets), [proteinBuckets]);

  return (
    <SafeArea edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.scrollView} showsVerticalScrollIndicator={false}>
        <Text variant="title1" style={styles.title}>
          {t("profile.title")}
        </Text>

        {data && (
          <>
            <View style={styles.hero}>
              <View style={[styles.avatar, { backgroundColor: color("accent") }]}>
                <UserRoundIcon size={30} strokeWidth={1.75} color={color("onAccent")} />
              </View>
              <View style={styles.heroText}>
                <Text variant="title2">{goalLabels[data.goal] ?? data.goal}</Text>
                <Text variant="subhead" tone="textSecondary">
                  {t("common.yearsOld", { count: age })} ·{" "}
                  {data.sex === "male" ? t("profile.male") : t("profile.female")}
                  {data.country ? ` · ${getCountryByCode(data.country).flag}` : ""}
                </Text>
              </View>
            </View>

            <View style={styles.stats}>
              <StatTile label={t("profile.weight")} value={formatWeight(trendWeight ?? data.weight, data.measurementSystem)} />
              <StatTile label="BMI" value={String(bmi)} />
              <StatTile label={t("profile.goalWeight")} value={formatWeight(data.phases?.at(0)?.targetWeight ?? data.targetWeight, data.measurementSystem)} />
            </View>

            <BodyweightOverview />
            <Button
              variant="secondary"
              onPress={() => {
                setWeightModalVisible(true);
              }}
            >
              {t("logBodyweight.title")}
            </Button>

            <TrendCard
              title={t("nutrition.calories")}
              data={calorieSeries}
              unit="kcal"
              formatValue={formatKcal}
              goodDirection="none"
              summary="average"
              emptyLabel={t("profile.noIntake")}
              onExpand={() => {
                router.navigate("/app/(home)/calories");
              }}
            />

            <TrendCard
              title={t("nutrition.protein")}
              data={proteinSeries}
              unit="g"
              formatValue={formatKcal}
              goodDirection="none"
              summary="average"
              tone="protein"
              emptyLabel={t("profile.noProtein")}
              onExpand={() => {
                router.navigate("/app/(home)/protein");
              }}
            />

            <SettingsGroup title={t("profile.sections.body")}>
              <ProfileRow label={t("profile.height")} value={formatHeight(data.height, data.measurementSystem)} />
              <ProfileRow
                label="BMI"
                value={getBmiClassification(bmi, { countryCode: data.country }).label}
              />
              {data.country ? (
                <ProfileRow label={t("profile.region")} value={getCountryByCode(data.country).name} />
              ) : null}
              <ProfileRow
                label={t("profile.activityLevel")}
                value={activityLabels[data.activityLevel] ?? data.activityLevel}
              />
              {data.resistanceTrainingExperience ? (
                <ProfileRow
                  label={t("profile.workoutLevel")}
                  value={t(lookup(EXP_KEYS, data.resistanceTrainingExperience) ?? "", undefined, data.resistanceTrainingExperience)}
                />
              ) : null}
              {data.dietaryPreference && data.dietaryPreference !== "none" ? (
                <ProfileRow label={t("profile.diet")} value={getDietaryPreferenceLabel(data.dietaryPreference)} />
              ) : null}
              {data.culinaryPreference ? (
                <ProfileRow
                  label={t("profile.cuisine")}
                  value={getCulinaryMeta(data.culinaryPreference as CulinaryPreference, data.country).shortLabel}
                />
              ) : null}
              {data.waist ? (
                <ProfileRow label={t("profile.waist")} value={formatMeasurement(data.waist, data.measurementSystem)} />
              ) : null}
            </SettingsGroup>
          </>
        )}

        <SettingsGroup title={t("profile.sections.plan")}>
          <SettingsItem
            text={t("settings.workoutRoutine")}
            Icon={DumbbellIcon}
            onPress={() => {
              setWorkoutModalVisible(true);
            }}
          />
          <SettingsItem
            text={t("settings.physique")}
            Icon={RulerIcon}
            onPress={() => {
              setPhysiqueModalVisible(true);
            }}
          />
          <Link href={"/app/(mealPlan)" as Href} asChild>
            <SettingsItem text={t("settings.mealPlanDiet")} Icon={UtensilsIcon} />
          </Link>
          <Link href={"/app/(settings)/tape" as Href} asChild>
            <SettingsItem text={t("measure.accurate")} Icon={RulerIcon} />
          </Link>
          <Link href="/app/(settings)/generateMacroTargets" asChild>
            <SettingsItem text={t("settings.changeGoal")} Icon={PieChartIcon} />
          </Link>
          <Link href={"/app/(settings)/macroSplit" as Href} asChild>
            <SettingsItem
              text={t("macroSplit.title")}
              Icon={ChartPieIcon}
              rightText={
                profile.macroSplit
                  ? `${split.protein}/${split.fat}/${split.carbs}`
                  : t("macroSplit.planDefault")
              }
            />
          </Link>
        </SettingsGroup>
        <SettingsGroup title={t("profile.sections.preferences")}>
          <Link href={"/app/(settings)/language" as Href} asChild>
            <SettingsItem
              text={t("settings.language")}
              Icon={GlobeIcon}
              rightText={
                preference === "system"
                  ? SUPPORTED_LANGUAGES[systemLanguage].nativeName
                  : SUPPORTED_LANGUAGES[language].nativeName
              }
            />
          </Link>
          <Link href={"/app/(settings)/units" as Href} asChild>
            <SettingsItem
              text={t("settings.unitsAndRegion")}
              Icon={RulerIcon}
              rightText={
                data?.measurementSystem === "imperial"
                  ? t("settings.imperialOption")
                  : t("settings.metricOption")
              }
            />
          </Link>
          <Link href={"/app/(settings)/scaleUnit" as Href} asChild>
            <SettingsItem text={t("settings.scaleUnit")} Icon={ScaleIcon} />
          </Link>
          <Link href={"/app/(settings)/notifications" as Href} asChild>
            <SettingsItem text={t("notificationSettings.title")} Icon={BellIcon} />
          </Link>
          <Link href={"/app/(settings)/health" as Href} asChild>
            <SettingsItem text={t("healthConnect.title")} Icon={HeartPulseIcon} />
          </Link>
          <Link href={"/app/(settings)/theme" as Href} asChild>
            <SettingsItem text={t("settings.appearance")} Icon={PaletteIcon} />
          </Link>
        </SettingsGroup>
        <SettingsGroup title={t("profile.sections.data")}>
          {/* Nothing to upgrade to while everything is free (the server's FREE_FOR_ALL). */}
          {!subscription?.freeForAll && (
            <Link href={"/app/paywall?source=profile" as Href} asChild>
              <SettingsItem
                text={t("pro.title")}
                Icon={SparklesIcon}
                rightText={
                  subscription?.isPro
                    ? subscription.periodType === "trial"
                      ? t("pro.trial")
                      : t("pro.active")
                    : t("pro.upgrade")
                }
              />
            </Link>
          )}
          <Link href={"/app/(settings)/feedback" as Href} asChild>
            <SettingsItem text={t("feedback.title")} Icon={MessageSquareIcon} />
          </Link>
          <Link href={"/app/(settings)/account" as Href} asChild>
            <SettingsItem
              text={t("account.title")}
              Icon={CircleUserIcon}
              rightText={accountLabel(account) ?? t("account.backUp")}
            />
          </Link>
          <AlertDialog
            trigger={
              <SettingsItem
                destructive
                text={t("settings.resetData")}
                Icon={Trash2Icon}
              />
            }
            destructive
            title={t("settings.resetDataTitle")}
            description={t("settings.resetDataDescription")}
            onConfirm={handleResetData}
          />
        </SettingsGroup>
      </ScrollView>

      {/* Modular progressive input sheets */}
      <LogWeightModal visible={weightModalVisible} setVisible={setWeightModalVisible} />
      <WorkoutSetupModal
        visible={workoutModalVisible}
        onClose={() => {
          setWorkoutModalVisible(false);
        }}
      />

      {data && (
        <PhysiqueInspectionModal
          visible={physiqueModalVisible}
          onClose={() => {
            setPhysiqueModalVisible(false);
          }}
          sex={sex}
          currentGoal={bodyGoalKey}
          currentBf={currentBf}
          targetBf={data.targetBodyFat ?? targetBf}
          currentWeight={data.weight}
          targetWeight={data.targetWeight}
          currentMuscle={body?.muscle}
          targetMuscle={data.targetMuscle}
          resistanceTrainingExperience={
            data.resistanceTrainingExperience ?? "beginner"
          }
          age={age}
          height={data.height}
          waist={data.waist}
          hip={data.hip}
          neck={data.neck}
          country={data.country}
          measurementSystem={data.measurementSystem}
        />
      )}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  title: {
    paddingTop: space.sm,
  },
  scrollView: {
    flexGrow: 1,
    gap: space.xl,
    paddingBottom: space["2xl"],
  },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  heroText: {
    flex: 1,
    gap: 2,
  },
  stats: {
    flexDirection: "row",
    gap: space.sm,
  },
  statTile: {
    flex: 1,
    gap: 2,
  },
});
