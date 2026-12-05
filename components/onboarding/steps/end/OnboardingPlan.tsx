import CircularProgress from "@/components/ui/CircularProgress";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import getColor from "@/lib/ui/getColor";
import { isProtected } from "@/lib/body/safety";
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/lib/nutrition/computeNutritionTargets";
import assessBody from "@/lib/body/assessBody";
import { formatPlanTime, getPlanRange } from "@/lib/nutrition/planTime";
import { space } from "@/lib/ui/tokens";
import kgToLbs from "@/lib/units/kgToLbs";
import { formatLocalDate } from "@/lib/units/temporal";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import AnimateableText from "react-native-animateable-text";
import { useAnimatedProps, useDerivedValue } from "react-native-reanimated";
import OnboardingStep from "../../OnboardingStep";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import calcRatio from "@/lib/utils/calcRatio";
import { useOnboardingContext } from "@/context/OnboardingContext";
import PlanInfoSheet from "./PlanInfoSheet";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { useTranslation } from "@/lib/i18n";
import useLegacyColor from "@/lib/ui/useLegacyColor";

type MacroCardProps = {
  name: string;
  amount: number;
  ratio: number;
  formatAmount: (amount: number) => string;
  color: string;
};

function MacroCard({
  name,
  amount,
  ratio,
  formatAmount,
  color,
}: MacroCardProps) {
  const styles = useThemedStyles(makeStyles);
  const progress = useProgress();
  const progressRatio = useDerivedValue(() => ratio * progress.value);

  const animatedProps = {
    weightText: useAnimatedProps(() => ({
      text: formatAmount(Math.round(amount * progress.value)),
    })),
  };

  return (
    <View style={styles.macroCard}>
      <Title size="16" style={styles.macroName}>
        {name}
      </Title>
      <View style={styles.macroAmountContainer}>
        <AnimateableText
          animatedProps={animatedProps.weightText}
          style={styles.macroAmountText}
        />
        <CircularProgress progress={progressRatio} color={color} />
      </View>
    </View>
  );
}

export default function OnboardingPlan() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { data } = useOnboardingContext();
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());

  // Worked out here, so going back and changing an answer shows up.
  const inputs = buildNutritionInputs({
    ...data,
    sex: data.sex ?? "male",
    activityLevel: data.activityLevel ?? "moderately_active",
    goal: data.goal ?? "maintain",
  });
  const { calories, carbs, protein, fat } = computeNutritionTargets(inputs);
  const body = assessBody(data);
  const spread = (body.high - body.low) / 2;
  const isWeighed = data.weighedAt !== undefined;
  const range = getPlanRange(spread, isWeighed);

  const isMetric = data.measurementSystem !== "imperial";
  const formatKg = (kg: number) =>
    isMetric ? `${Math.round(kg * 10) / 10} kg` : `${Math.round(kgToLbs(kg) * 10) / 10} lbs`;
  const phases = data.phases ?? [];
  const steps = phases.map((phase, i) => ({
    ...phase,
    from: i === 0 ? data.weight : phases[i - 1].targetWeight,
  }));
  const totalWeeks = phases.reduce<number | undefined>(
    (sum, p) => (sum === undefined || p.weeks === undefined ? undefined : sum + p.weeks),
    0,
  );
  const month = (weeks: number) =>
    formatLocalDate(now + weeks * 7 * 86_400_000, { month: "short", year: "numeric" });
  const arrival =
    totalWeeks === undefined || totalWeeks === 0
      ? undefined
      : [...new Set([totalWeeks * range.early, totalWeeks * range.late].map(month))].join(
          " – ",
        );

  const macros = useMemo(
    () => [
      {
        name: t("nutrition.calories"),
        amount: calories,
        ratio: 1,
        color: getColor("calorie"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}`;
        },
      },
      {
        name: t("nutrition.carbs"),
        amount: carbs,
        ratio: calcRatio(macrosToKcal({ carbs }), calories),
        color: getColor("carb"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}g`;
        },
      },
      {
        name: t("nutrition.protein"),
        amount: protein,
        ratio: calcRatio(macrosToKcal({ protein }), calories),
        color: getColor("protein"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}g`;
        },
      },
      {
        name: t("nutrition.fat"),
        amount: fat,
        ratio: calcRatio(macrosToKcal({ fat }), calories),
        color: getColor("fat"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}g`;
        },
      },
    ],
    [calories, carbs, protein, fat, getColor, t]
  );

  return (
    <OnboardingStep title={t("creatingPlan.ready")}>
      <View style={styles.container}>
        <View style={styles.recommendationsContainer}>
          <View style={styles.header}>
            <PlanInfoSheet />
            <Title size="18" style={{ marginRight: 22 }}>
              {t("creatingPlan.dailyRecommendations")}
            </Title>
          </View>
          <View style={styles.macrosContainer}>
            {Array(2)
              .fill(0)
              .map((_, i) => (
                <View key={`macro-row-${i}`} style={styles.macroRow}>
                  {macros.slice(i * 2, i * 2 + 2).map((item) => (
                    <MacroCard
                      key={`macros-${item.name}-${item.amount}`}
                      {...item}
                    />
                  ))}
                </View>
              ))}
          </View>
        </View>
        {steps.length > 0 && (
          <Surface style={styles.card}>
            {steps.map((step, i) => (
              <View key={step.plan}>
                <Text variant="headline" numeric>
                  {`${steps.length > 1 ? `${i + 1}. ` : ""}${formatKg(step.from)} → ${formatKg(step.targetWeight)}`}
                </Text>
                <Text variant="subhead" tone="textSecondary" numeric>
                  {formatPlanTime(t, step.weeks, spread, isWeighed) ?? ""}
                </Text>
              </View>
            ))}
            {arrival !== undefined && (
              <Text variant="subhead">{t("planReveal.arrival", { date: arrival })}</Text>
            )}
            {arrival !== undefined && !isWeighed && (
              <Text variant="subhead" tone="textSecondary">
                {t("planReveal.estimate")}
              </Text>
            )}
          </Surface>
        )}
        <Text variant="subhead" tone="textSecondary" style={styles.centered}>
          {t(isProtected(data) ? "safety.note" : "planReveal.auto")}
        </Text>
      </View>
    </OnboardingStep>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.md,
  },
  centered: {
    textAlign: "center",
  },
  card: {
    width: "100%",
    gap: space.md,
  },
  recommendationsContainer: {
    backgroundColor: getColor("muted"),
    width: "100%",
    padding: 20,
    borderRadius: 16,
  },
  header: {
    gap: 2,
    paddingBottom: 24,
  },
  macrosContainer: {
    gap: 12,
  },
  macroRow: {
    flexDirection: "row",
    gap: 12,
  },
  macroCard: {
    backgroundColor: getColor("background"),
    flex: 1,
    padding: 12,
    borderRadius: 12,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("secondary"),
  },
  macroName: {
    textAlign: "center",
    paddingBottom: 8,
  },
  macroAmountContainer: {
    width: "100%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  macroAmountText: {
    fontSize: 20,
    position: "absolute",
    fontWeight: "700",
    color: getColor("foreground"),
    includeFontPadding: false,
  },
});
