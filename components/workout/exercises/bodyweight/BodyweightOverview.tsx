import TrendCard from "@/components/workout/charts/TrendCard";
import { useProfile } from "@/lib/db/hooks";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { rangeSeries } from "@/lib/workout/chart/rangeSeries";
import useDailyBodyweight from "@/lib/workout/hooks/bodyweight/useDailyBodyweight";
import { eachDayOfInterval, format, subDays } from "date-fns";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { useTranslation } from "@/lib/i18n";
import { isWaterDay } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import { StyleSheet, View } from "react-native";

export default function BodyweightOverview() {
  const { t } = useTranslation();
  const bodyweight = useDailyBodyweight();
  const unit = useWeightUnit();
  const router = useRouter();
  const { data: profile } = useProfile();
  const goal = profile?.goal;
  const cycle = useCycleLog();
  // Around a period the scale reads high with water: said beside the chart so a jump doesn't worry (ISS-031).
  const isWater =
    profile?.sex === "female" &&
    profile.menopauseStage !== "menopause" &&
    cycle.enabled &&
    cycle.periods.length > 0 &&
    isWaterDay(Date.now(), cycle.periods, profile.menopauseStage);

  const data = useMemo(() => {
    const end = new Date();
    const days: Record<string, number | null> = {};
    for (const day of eachDayOfInterval({ start: subDays(end, 29), end })) {
      const key = format(day, "yyyy-MM-dd");
      days[key] = bodyweight[key] ?? null;
    }
    return rangeSeries("1M", { daily: days, weekly: {}, monthly: {} });
  }, [bodyweight]);

  const card = (
    <TrendCard
      title={t("workout.bodyweight")}
      data={data}
      unit={unit}
      goodDirection={goal === "gain" ? "up" : goal === "lose" ? "down" : "none"}
      onExpand={() => {
        router.navigate("/app/(workout)/statistics/bodyweight");
      }}
    />
  );
  if (!isWater) return card;
  return (
    <View style={styles.stack}>
      {card}
      <Text variant="caption" tone="textSecondary" style={styles.note}>
        {t("cycle.waterNote")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xs },
  note: { paddingHorizontal: space.xs },
});
