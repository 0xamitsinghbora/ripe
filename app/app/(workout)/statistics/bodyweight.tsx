import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import { useProfile } from "@/lib/db/hooks";
import useWeightUnit from "@/lib/units/useWeightUnit";
import useDailyBodyweight from "@/lib/workout/hooks/bodyweight/useDailyBodyweight";
import useMonthlyBodyweight from "@/lib/workout/hooks/bodyweight/useMonthlyBodyweight";
import useWeeklyBodyweight from "@/lib/workout/hooks/bodyweight/useWeeklyBodyweight";
import { useMemo } from "react";
import { useTranslation } from "@/lib/i18n";

export default function BodyweightStatisticsScreen() {
  const { t } = useTranslation();
  const goal = useProfile().data?.goal;
  const daily = useDailyBodyweight();
  const weekly = useWeeklyBodyweight();
  const monthly = useMonthlyBodyweight();
  const buckets = useMemo(() => ({ daily, weekly, monthly }), [daily, weekly, monthly]);

  return (
    <TrendStatisticsScreen
      nativeHeader
      title={t("workout.bodyweight")}
      buckets={buckets}
      unit={useWeightUnit()}
      goodDirection={goal === "gain" ? "up" : goal === "lose" ? "down" : "none"}
      emptyLabel={t("bodyweightStats.empty")}
      footnote={t("bodyweightStats.foot")}
    />
  );
}
