import Button from "@/components/ui/Button";
import TrendCard from "@/components/workout/charts/TrendCard";
import BodyweightOverview from "@/components/workout/exercises/bodyweight/BodyweightOverview";
import { useTranslation } from "@/lib/i18n";
import useCalorieBuckets from "@/lib/nutrition/useCalorieBuckets";
import useMacroBuckets from "@/lib/nutrition/useMacroBuckets";
import { space } from "@/lib/ui/theme";
import { rangeSeries } from "@/lib/workout/chart/rangeSeries";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

const formatKcal = (v: number) => Math.round(v).toLocaleString();

type Props = {
  onLogWeight: () => void;
};

/**
 * 30-day bodyweight, calorie, and protein trend cards, with the bodyweight log
 * action tightly grouped right under the bodyweight chart.
 */
export default function ProfileTrends({ onLogWeight }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const calorieBuckets = useCalorieBuckets();
  const calorieSeries = useMemo(() => rangeSeries("1M", calorieBuckets), [calorieBuckets]);
  const proteinBuckets = useMacroBuckets("protein");
  const proteinSeries = useMemo(() => rangeSeries("1M", proteinBuckets), [proteinBuckets]);

  return (
    <View style={styles.section}>
      <View style={styles.bodyweightGroup}>
        <BodyweightOverview />
        <Button variant="secondary" onPress={onLogWeight}>
          {t("logBodyweight.title")}
        </Button>
      </View>

      <TrendCard
        title={t("nutrition.calories")}
        data={calorieSeries}
        unit="kcal"
        formatValue={formatKcal}
        goodDirection="none"
        summary="average"
        emptyLabel={t("profile.noIntake")}
        onExpand={() => {
          router.navigate("/app/(home)/calories");
        }}
      />

      <TrendCard
        title={t("nutrition.protein")}
        data={proteinSeries}
        unit="g"
        formatValue={formatKcal}
        goodDirection="none"
        summary="average"
        tone="protein"
        emptyLabel={t("profile.noProtein")}
        onExpand={() => {
          router.navigate("/app/(home)/protein");
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  bodyweightGroup: {
    gap: space.sm,
  },
});
