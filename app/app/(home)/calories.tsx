import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import useMacroBuckets from "@/lib/nutrition/useMacroBuckets";
import { formatInteger } from "@/shared/math";

export default function CaloriesStatisticsScreen() {
  return (
    <TrendStatisticsScreen
      title="Calories"
      buckets={useMacroBuckets("calories")}
      unit="kcal"
      formatValue={formatInteger}
      goodDirection="none"
      summary="average"
      emptyLabel="Log a meal to see your intake"
      footnote="Days without logged meals are skipped, not counted as zero."
    />
  );
}
