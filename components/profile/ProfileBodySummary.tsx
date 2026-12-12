import SettingsGroup from "@/components/settings/SettingsGroup";
import ListRow from "@/components/ui/ListRow";
import Stat from "@/components/ui/Stat";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useTranslation } from "@/lib/i18n";
import { CulinaryPreference, getCulinaryMeta, getDietaryPreferenceLabel } from "@/lib/mealPlan/labels";
import { space } from "@/lib/ui/theme";
import useColors from "@/lib/ui/useColors";
import { getCountryByCode } from "@/lib/units/countries";
import { getBmiClassification } from "@/lib/units/healthStandards";
import { formatHeight, formatMeasurement, formatWeight } from "@/lib/units/localization";
import { lookup } from "@/lib/workout/utils/safeAccess";
import type { ProfileData } from "@/shared/domain";
import { StyleSheet, View } from "react-native";

const EXP_KEYS: Record<string, string> = {
  none: "profile.exp.none",
  beginner: "profile.exp.beginner",
  intermediate: "profile.exp.intermediate",
  advanced: "profile.exp.advanced",
};

const formatKcal = (v: number) => Math.round(v).toLocaleString();

type BurnInfo = {
  kcal: number;
  isMeasured: boolean;
};

type Props = {
  data: ProfileData;
  trendWeight?: number;
  bmi: number;
  burn?: BurnInfo;
  hidesBodyNumbers: boolean;
  hidesTargets: boolean;
};

/**
 * Consolidated body snapshot card (Weight, Goal Weight, and Daily Burn in one
 * calm surface) followed by the "Body & goals" grouped details list.
 */
export default function ProfileBodySummary({
  data,
  trendWeight,
  bmi,
  burn,
  hidesBodyNumbers,
  hidesTargets,
}: Props) {
  const { t } = useTranslation();
  const { color } = useColors();

  const activityLabels: Record<string, string> = {
    sedentary: t("onboarding.activityLevel.sedentary"),
    lightly_active: t("onboarding.activityLevel.lightlyActive"),
    moderately_active: t("onboarding.activityLevel.moderatelyActive"),
    very_active: t("onboarding.activityLevel.veryActive"),
  };

  const goalWeight = data.phases?.at(0)?.targetWeight ?? data.targetWeight;
  const bmiCategory = getBmiClassification(bmi, { countryCode: data.country }).label;

  return (
    <View style={styles.container}>
      {/* Eating-disorder gate (ISS-021): no weight, BMI, goal weight, or burn. */}
      {!hidesBodyNumbers ? (
        <Surface padding="lg" style={styles.summaryCard}>
          <View style={styles.weightRow}>
            <Stat
              size="title1"
              selectable
              value={formatWeight(trendWeight ?? data.weight, data.measurementSystem)}
              label={t("profile.weight")}
              style={styles.statItem}
            />
            {!hidesTargets ? (
              <Stat
                size="title1"
                selectable
                value={formatWeight(goalWeight, data.measurementSystem)}
                label={t("profile.goalWeight")}
                style={styles.statItem}
              />
            ) : null}
          </View>

          {/* What this body burns a day, learned from weigh-ins and logs (ISS-057). */}
          {burn && !hidesTargets ? (
            <>
              <View style={[styles.divider, { backgroundColor: color("border") }]} />
              <View style={styles.burnBlock}>
                <Text variant="headline" numeric selectable>
                  {t("profile.burn", { kcal: formatKcal(burn.kcal) })}
                </Text>
                <Text variant="subhead" tone="textSecondary">
                  {burn.isMeasured ? t("profile.burnMeasured") : t("profile.burnEstimated")}
                </Text>
              </View>
            </>
          ) : null}
        </Surface>
      ) : null}

      <SettingsGroup title={t("profile.sections.body")}>
        <ListRow
          title={t("profile.height")}
          value={formatHeight(data.height, data.measurementSystem)}
          selectableValue
        />
        {!hidesBodyNumbers ? (
          <ListRow
            title="BMI"
            value={`${bmi} (${bmiCategory})`}
            selectableValue
          />
        ) : null}
        {data.country ? (
          <ListRow
            title={t("profile.region")}
            value={getCountryByCode(data.country).name}
          />
        ) : null}
        <ListRow
          title={t("profile.activityLevel")}
          value={activityLabels[data.activityLevel] ?? data.activityLevel}
        />
        {data.dailyMovement ? (
          <ListRow
            title={t("profile.dailyMovement")}
            value={t(`dailyMovement.${data.dailyMovement}`)}
          />
        ) : null}
        {data.resistanceTrainingExperience ? (
          <ListRow
            title={t("profile.workoutLevel")}
            value={t(lookup(EXP_KEYS, data.resistanceTrainingExperience) ?? "", undefined, data.resistanceTrainingExperience)}
          />
        ) : null}
        {data.dietaryPreference && data.dietaryPreference !== "none" ? (
          <ListRow
            title={t("profile.diet")}
            value={getDietaryPreferenceLabel(data.dietaryPreference)}
          />
        ) : null}
        {data.culinaryPreference ? (
          <ListRow
            title={t("profile.cuisine")}
            value={getCulinaryMeta(data.culinaryPreference as CulinaryPreference, data.country).shortLabel}
          />
        ) : null}
        {data.waist && !hidesBodyNumbers ? (
          <ListRow
            title={t("profile.waist")}
            value={formatMeasurement(data.waist, data.measurementSystem)}
            selectableValue
          />
        ) : null}
      </SettingsGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.xl,
  },
  summaryCard: {
    gap: space.md,
  },
  weightRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.xl,
  },
  statItem: {
    minWidth: 120,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  burnBlock: {
    gap: space.xs,
  },
});
