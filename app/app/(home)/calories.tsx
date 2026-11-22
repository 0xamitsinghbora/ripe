import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import useCalorieBuckets from "@/lib/nutrition/useCalorieBuckets";

const formatKcal = (v: number) => Math.round(v).toLocaleString();

export default function CaloriesStatisticsScreen() {
  return (
    <TrendStatisticsScreen
      title="Calories"
      buckets={useCalorieBuckets()}
      unit="kcal"
      formatValue={formatKcal}
      goodDirection="none"
      summary="average"
      emptyLabel="Log a meal to see your intake"
      footnote="Days without logged meals are skipped, not counted as zero."
    />
  );
}
