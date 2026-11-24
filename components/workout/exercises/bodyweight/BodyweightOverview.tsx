import TrendCard from "@/components/workout/charts/TrendCard";
import { useProfile } from "@/lib/db/hooks";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { rangeSeries } from "@/lib/workout/chart/rangeSeries";
import useDailyBodyweight from "@/lib/workout/hooks/bodyweight/useDailyBodyweight";
import { eachDayOfInterval, format, subDays } from "date-fns";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { useTranslation } from "@/lib/i18n";

export default function BodyweightOverview() {
  const { t } = useTranslation();
  const bodyweight = useDailyBodyweight();
  const unit = useWeightUnit();
  const router = useRouter();
  const goal = useProfile().data?.goal;

  const data = useMemo(() => {
    const end = new Date();
    const days: Record<string, number | null> = {};
    for (const day of eachDayOfInterval({ start: subDays(end, 29), end })) {
      const key = format(day, "yyyy-MM-dd");
      days[key] = bodyweight[key] ?? null;
    }
    return rangeSeries("1M", { daily: days, weekly: {}, monthly: {} });
  }, [bodyweight]);

  return (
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
}
