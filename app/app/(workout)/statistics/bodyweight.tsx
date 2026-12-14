import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import { useProfile } from "@/lib/db/hooks";
import useWeightUnit from "@/lib/units/useWeightUnit";
import useBodyweightBuckets from "@/lib/body/useBodyweightBuckets";

export default function BodyweightStatisticsScreen() {
  const goal = useProfile().data?.goal;
  const buckets = useBodyweightBuckets();

  return (
    <TrendStatisticsScreen
      title="Bodyweight"
      buckets={buckets}
      unit={useWeightUnit()}
      goodDirection={goal === "gain" ? "up" : goal === "lose" ? "down" : "none"}
      emptyLabel="Log your bodyweight to see a trend"
      footnote="Weekly and monthly points are averages of your logs."
    />
  );
}
