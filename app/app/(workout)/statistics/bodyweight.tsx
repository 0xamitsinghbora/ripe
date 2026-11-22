import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import useWeightUnit from "@/lib/units/useWeightUnit";
import useDailyBodyweight from "@/lib/workout/hooks/bodyweight/useDailyBodyweight";
import useMonthlyBodyweight from "@/lib/workout/hooks/bodyweight/useMonthlyBodyweight";
import useWeeklyBodyweight from "@/lib/workout/hooks/bodyweight/useWeeklyBodyweight";
import { useMemo } from "react";

export default function BodyweightStatisticsScreen() {
  const daily = useDailyBodyweight();
  const weekly = useWeeklyBodyweight();
  const monthly = useMonthlyBodyweight();
  const buckets = useMemo(() => ({ daily, weekly, monthly }), [daily, weekly, monthly]);

  return (
    <TrendStatisticsScreen
      title="Bodyweight"
      buckets={buckets}
      unit={useWeightUnit()}
      goodDirection="down"
      emptyLabel="Log your bodyweight to see a trend"
      footnote="Weekly and monthly points are averages of your logs."
    />
  );
}
