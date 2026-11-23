import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import useWeightUnit from "@/lib/units/useWeightUnit";
import useDailyBodyweight from "@/lib/workout/hooks/bodyweight/useDailyBodyweight";
import useMonthlyBodyweight from "@/lib/workout/hooks/bodyweight/useMonthlyBodyweight";
import useWeeklyBodyweight from "@/lib/workout/hooks/bodyweight/useWeeklyBodyweight";
import { useMemo } from "react";
import { useTranslation } from "@/lib/i18n";

export default function BodyweightStatisticsScreen() {
  const { t } = useTranslation();
  const daily = useDailyBodyweight();
  const weekly = useWeeklyBodyweight();
  const monthly = useMonthlyBodyweight();
  const buckets = useMemo(() => ({ daily, weekly, monthly }), [daily, weekly, monthly]);

  return (
    <TrendStatisticsScreen
      title={t("workout.bodyweight")}
      buckets={buckets}
      unit={useWeightUnit()}
      goodDirection="down"
      emptyLabel={t("bodyweightStats.empty")}
      footnote={t("bodyweightStats.foot")}
    />
  );
}
