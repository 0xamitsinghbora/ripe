import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import useMacroBuckets from "@/lib/nutrition/useMacroBuckets";
import { formatInteger } from "@/shared/math";

export default function ProteinStatisticsScreen() {
  return (
    <TrendStatisticsScreen
      title="Protein"
      buckets={useMacroBuckets("protein")}
      unit="g"
      formatValue={formatInteger}
      goodDirection="none"
      summary="average"
      tone="protein"
      emptyLabel="Log a meal to see your protein"
      footnote="Days without logged meals are skipped, not counted as zero."
    />
  );
}
