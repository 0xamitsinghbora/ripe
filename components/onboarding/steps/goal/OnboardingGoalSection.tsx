import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import getColor from "@/lib/ui/getColor";
import { useOnboardingContext } from "@/context/OnboardingContext";
import estimateBodyFatPercentage from "@/lib/nutrition/estimateBodyFatPercentage";
import { getLookForFat } from "@/lib/body/assessBody";
import { bmiCategoryLabel, getArchetypeText, getBmiCategory } from "@/lib/nutrition/bodyGoal";
import { useTranslation } from "@/lib/i18n";
import getAge from "@/lib/utils/getAge";
import CircularProgress from "@/components/ui/CircularProgress";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import OnboardingStep from "../../OnboardingStep";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

export default function OnboardingGoalSection() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { data } = useOnboardingContext();
  const { t } = useTranslation();

  const sex = data.sex ?? "male";
  const age = getAge(new Date(data.birthDate));
  const bmi = data.weight / (data.height * data.height);
  const bfPercent = estimateBodyFatPercentage({
    weight: data.weight,
    height: data.height,
    age,
    sex,
  });

  const bmiCategory = bmiCategoryLabel(getBmiCategory(bmi));
  const bfCategory = getArchetypeText(getLookForFat(sex, bfPercent)).label;
  const waistToHip =
    data.waist !== undefined && data.hip !== undefined && data.hip !== 0
      ? data.waist / data.hip
      : null;

  const bfProgress = Math.min(bfPercent / 50, 1);

  return (
    <OnboardingStep title={t("bodyProfile.title")}>
      <View style={styles.container}>
        <Animated.View
          entering={FadeInDown.duration(400).delay(100)}
          style={styles.card}
        >
          <View style={styles.gaugeRow}>
            <View style={styles.gaugeContainer}>
              <CircularProgress
                progress={bfProgress}
                size={80}
                strokeWidth={6}
                color={getColor("primary")}
              />
              <View style={styles.gaugeLabel}>
                <Title size="20">{Math.round(bfPercent)}%</Title>
                <Text size="12" color={getColor("mutedForeground")}>
                  {t("bodyProfile.bodyFat")}
                </Text>
              </View>
            </View>
            <View style={styles.statsColumn}>
              <StatRow label={t("bodyProfile.category")} value={bfCategory} />
              <StatRow label="BMI" value={`${bmi.toFixed(1)} (${bmiCategory})`} />
              {waistToHip !== null && (
                <StatRow label={t("bodyProfile.waistToHip")} value={waistToHip.toFixed(2)} />
              )}
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(300)}>
          <Text
            size="14"
            color={getColor("mutedForeground")}
            style={styles.note}
          >
            {t("bodyProfile.note")}
          </Text>
        </Animated.View>
      </View>
    </OnboardingStep>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.statRow}>
      <Text size="12" color={getColor("mutedForeground")}>
        {label}
      </Text>
      <Text size="14" weight="600">
        {value}
      </Text>
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    gap: 16,
  },
  card: {
    backgroundColor: getColor("muted"),
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  gaugeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },
  gaugeContainer: {
    width: 80,
    height: 80,
    alignItems: "center",
    justifyContent: "center",
  },
  gaugeLabel: {
    position: "absolute",
    alignItems: "center",
  },
  statsColumn: {
    flex: 1,
    gap: 8,
  },
  statRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  note: {
    textAlign: "center",
  },
});
