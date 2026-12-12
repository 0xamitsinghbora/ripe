import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import useCalorieBuckets from "@/lib/nutrition/useCalorieBuckets";
import { useTranslation } from "@/lib/i18n";

const formatKcal = (v: number) => Math.round(v).toLocaleString();

export default function CaloriesStatisticsScreen() {
  const { t } = useTranslation();
  return (
    <TrendStatisticsScreen
      nativeHeader
      title={t("nutrition.calories")}
      buckets={useCalorieBuckets()}
      unit="kcal"
      formatValue={formatKcal}
      goodDirection="none"
      summary="average"
      emptyLabel={t("profile.noIntake")}
      footnote={t("trend.skippedDays")}
    />
  );
}
