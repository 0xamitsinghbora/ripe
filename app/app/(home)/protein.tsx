import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import useMacroBuckets from "@/lib/nutrition/useMacroBuckets";

const formatGrams = (v: number) => Math.round(v).toLocaleString();

export default function ProteinStatisticsScreen() {
  return (
    <TrendStatisticsScreen
      title="Protein"
      buckets={useMacroBuckets("protein")}
      unit="g"
      formatValue={formatGrams}
      goodDirection="none"
      summary="average"
      tone="protein"
      emptyLabel="Log a meal to see your protein"
      footnote="Days without logged meals are skipped, not counted as zero."
    />
  );
}
