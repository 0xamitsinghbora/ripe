import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import useMacroBuckets from "@/lib/nutrition/useMacroBuckets";
import { useTranslation } from "@/lib/i18n";

const formatGrams = (v: number) => Math.round(v).toLocaleString();

export default function ProteinStatisticsScreen() {
  const { t } = useTranslation();
  return (
    <TrendStatisticsScreen
      nativeHeader
      title={t("nutrition.protein")}
      buckets={useMacroBuckets("protein")}
      unit="g"
      formatValue={formatGrams}
      goodDirection="none"
      summary="average"
      tone="protein"
      emptyLabel={t("profile.noProtein")}
      footnote={t("trend.skippedDays")}
    />
  );
}
