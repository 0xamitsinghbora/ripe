import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TrendCard from "@/components/workout/charts/TrendCard";
import BodyweightOverview from "@/components/workout/exercises/bodyweight/BodyweightOverview";
import { useTranslation } from "@/lib/i18n";
import useCalorieBuckets from "@/lib/nutrition/useCalorieBuckets";
import useMacroBuckets from "@/lib/nutrition/useMacroBuckets";
import { space } from "@/lib/ui/theme";
import { rangeSeries } from "@/lib/workout/chart/rangeSeries";
import useBodyweightLogs from "@/lib/workout/hooks/bodyweight/useBodyweightLogs";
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
  // A chart needs at least two days to show a trend; until then it is a lone dot.
  const hasIntake = Object.keys(calorieBuckets.daily).length > 1;
  const hasWeighIns = useBodyweightLogs().length > 0;

  return (
    <View style={styles.section}>
      {hasWeighIns ? (
        <View style={styles.bodyweightGroup}>
          <BodyweightOverview />
          <Button variant="secondary" onPress={onLogWeight}>
            {t("logBodyweight.title")}
          </Button>
        </View>
      ) : (
        // No weigh-ins yet: an empty chart says nothing, so ask for the first one.
        <Surface style={styles.emptyWeight}>
          <View style={styles.emptyText}>
            <Text variant="headline">{t("workout.bodyweight")}</Text>
            <Text variant="subhead" tone="textSecondary">
              {t("profile.weighInHint")}
            </Text>
          </View>
          <Button size="sm" variant="secondary" onPress={onLogWeight}>
            {t("profile.logWeight")}
          </Button>
        </Surface>
      )}

      {hasIntake ? (
        <>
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
        </>
      ) : null}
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
  emptyWeight: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  emptyText: {
    flex: 1,
    gap: space.xs,
  },
});
