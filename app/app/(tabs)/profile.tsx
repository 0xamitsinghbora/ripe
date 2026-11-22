import React, { useState } from "react";
import SettingsGroup from "@/components/settings/SettingsGroup";
import SettingsItem from "@/components/settings/SettingsItem";
import AlertDialog from "@/components/ui/AlertDialog";
import Card from "@/components/ui/Card";
import SafeArea from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { useProfile } from "@/lib/db/hooks";
import { resetProfile } from "@/lib/db/repositories/profileRepository";
import { resetMeals } from "@/lib/db/repositories/mealRepository";
import getColor from "@/lib/ui/getColor";
import {
  formatHeight,
  formatWeight,
  formatMeasurement,
} from "@/lib/units/localization";
import { getCountryByCode } from "@/lib/units/countries";
import { Href, Link, useRouter } from "expo-router";
import {
  DumbbellIcon,
  GlobeIcon,
  PaletteIcon,
  PieChartIcon,
  RulerIcon,
  ScaleIcon,
  Trash2Icon,
  UtensilsIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslation, SUPPORTED_LANGUAGES } from "@/lib/i18n";
import WorkoutSetupModal from "@/components/workout/WorkoutSetupModal";
import PhysiqueInspectionModal from "@/components/body/PhysiqueInspectionModal";
import estimateBodyFatPercentage from "@/lib/nutrition/estimateBodyFatPercentage";
import { getTargetBfRange, BodyGoal } from "@/lib/nutrition/bodyGoal";
import getAge from "@/lib/utils/getAge";
import {
  getDietaryPreferenceLabel,
  getCulinaryMeta,
  CulinaryPreference,
} from "@/lib/mealPlan/regionalDatabases";
import {
  calculateBmi,
  getBmiClassification,
} from "@/lib/units/healthStandards";

const EXP_LABELS: Record<string, string> = {
  none: "None",
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text size="14" color={getColor("mutedForeground")}>
        {label}
      </Text>
      <Text size="16" weight="500">
        {value}
      </Text>
    </View>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const profile = useProfile();
  const data = profile.data;
  const { t, language, preference, systemLanguage } = useTranslation();

  const [workoutModalVisible, setWorkoutModalVisible] = useState(false);
  const [physiqueModalVisible, setPhysiqueModalVisible] = useState(false);

  const handleResetData = () => {
    resetMeals();
    resetProfile();
    if (router.canDismiss()) router.dismissAll();
    router.replace("/onboarding");
  };

  const age = data ? getAge(new Date(data.birthDate)) : 25;
  const sex = data?.sex ?? "male";
  const currentBf = data
    ? estimateBodyFatPercentage({
        weight: data.weight,
        height: data.height,
        age,
        sex,
      })
    : 18;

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

  return (
    <SafeArea edges={["top", "left", "right"]}>
      <Title style={styles.title}>{t("profile.title")}</Title>
      <ScrollView
        contentContainerStyle={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        {data && (
          <Card>
            <View style={styles.profileInfo}>
              <ProfileRow
                label={t("profile.sex")}
                value={data.sex === "male" ? t("profile.male") : t("profile.female")}
              />
              <ProfileRow
                label={t("profile.age")}
                value={t("common.yearsOld", { count: age })}
              />
              <ProfileRow
                label={t("profile.height")}
                value={formatHeight(data.height, data.measurementSystem)}
              />
              <ProfileRow
                label={t("profile.weight")}
                value={formatWeight(data.weight, data.measurementSystem)}
              />
              <ProfileRow
                label="BMI"
                value={`${calculateBmi(data.weight, data.height)} • ${
                  getBmiClassification(calculateBmi(data.weight, data.height), {
                    countryCode: data.country,
                  }).label
                }`}
              />
              {data.country && (
                <ProfileRow
                  label={t("profile.region")}
                  value={`${getCountryByCode(data.country).flag} ${getCountryByCode(data.country).name}`}
                />
              )}
              <ProfileRow
                label={t("profile.activityLevel")}
                value={activityLabels[data.activityLevel] ?? data.activityLevel}
              />
              <ProfileRow
                label={t("profile.goal")}
                value={goalLabels[data.goal] ?? data.goal}
              />
              {data.resistanceTrainingExperience && (
                <ProfileRow
                  label={t("profile.workoutLevel")}
                  value={
                    EXP_LABELS[data.resistanceTrainingExperience] ??
                    data.resistanceTrainingExperience
                  }
                />
              )}
              {data.dietaryPreference && data.dietaryPreference !== "none" && (
                <ProfileRow
                  label={t("profile.diet")}
                  value={getDietaryPreferenceLabel(data.dietaryPreference)}
                />
              )}
              {data.culinaryPreference && (
                <ProfileRow
                  label="Cuisine"
                  value={`${getCulinaryMeta(data.culinaryPreference as CulinaryPreference, data.country).flag} ${getCulinaryMeta(data.culinaryPreference as CulinaryPreference, data.country).label.replace(" Cuisine", "")}`}
                />
              )}
              {data.waist && (
                <ProfileRow
                  label={t("profile.waist")}
                  value={formatMeasurement(data.waist, data.measurementSystem)}
                />
              )}
            </View>
          </Card>
        )}

        <SettingsGroup>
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
          <Link href="/app/(settings)/adjustMacroTargets" asChild>
            <SettingsItem text={t("settings.adjustMacros")} Icon={PieChartIcon} />
          </Link>
          <Link href={"/app/(settings)/language" as Href} asChild>
            <SettingsItem
              text={t("settings.language")}
              Icon={GlobeIcon}
              rightText={
                preference === "system"
                  ? `${t("settings.systemDefault")} (${SUPPORTED_LANGUAGES[systemLanguage]?.nativeName ?? "English"})`
                  : `${SUPPORTED_LANGUAGES[language]?.flag ?? "🇺🇸"} ${SUPPORTED_LANGUAGES[language]?.nativeName ?? "English"}`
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
          <Link href={"/app/(settings)/theme" as Href} asChild>
            <SettingsItem text={t("settings.appearance")} Icon={PaletteIcon} />
          </Link>
        </SettingsGroup>
        <SettingsGroup>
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
          targetBf={targetBf}
          currentWeight={data.weight}
          targetWeight={data.targetWeight}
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
    paddingBottom: 16,
  },
  scrollView: {
    flexGrow: 1,
    gap: 12,
    paddingBottom: 24,
  },
  profileInfo: {
    gap: 12,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
});
