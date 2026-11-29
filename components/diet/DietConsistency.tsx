import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import type { Consistency } from "@/lib/mealPlan/planDay";
import { useTranslation } from "@/lib/i18n";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = { consistency: Consistency };

/** How much of the plan was eaten this week, and a nudge that fits. */
export default function DietConsistency({ consistency }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const { percent, eaten, skipped, days } = consistency;

  // Nothing marked yet: say how it works instead of showing 0%.
  if (eaten + skipped === 0) {
    return (
      <Surface style={styles.card}>
        <Text variant="headline">{t("dietPlan.consistency.title")}</Text>
        <Text variant="subhead" tone="textSecondary">
          {t("dietPlan.consistency.empty")}
        </Text>
      </Surface>
    );
  }

  const message =
    percent >= 80
      ? t("dietPlan.consistency.great")
      : percent >= 50
        ? t("dietPlan.consistency.good")
        : t("dietPlan.consistency.low");
  const barColor = percent >= 80 ? color("success") : percent >= 50 ? color("accent") : color("warning");

  return (
    <Surface style={styles.card}>
      <View style={styles.row}>
        <Text variant="headline" style={styles.flex}>
          {t("dietPlan.consistency.title")}
        </Text>
        <Text variant="title2" numeric>
          {percent}%
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: color("fill") }]}>
        <View style={[styles.bar, { width: `${Math.min(100, percent)}%`, backgroundColor: barColor }]} />
      </View>
      <Text variant="subhead" tone="textSecondary">
        {message}
      </Text>
      <Text variant="caption" tone="textTertiary">
        {t("dietPlan.consistency.detail", { eaten, skipped, days })}
      </Text>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  flex: {
    flex: 1,
  },
  track: {
    height: 8,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  bar: {
    height: "100%",
    borderRadius: radius.full,
  },
});
