import Icon from "@/components/ui/Icon";
import PressableScale from "@/components/ui/PressableScale";
import TrendCard from "@/components/workout/charts/TrendCard";
import SimpleDialog from "@/components/workout/ui/SimpleDialog";
import useDailyGlobalScore from "@/lib/workout/hooks/score/global/useDailyGlobalScore";
import useDailyScore from "@/lib/workout/hooks/score/useDailyScore";
import { rangeSeries } from "@/lib/workout/chart/rangeSeries";
import { eachDayOfInterval, format, subDays } from "date-fns";
import { Exercise } from "@/zod/schemas/workout/ExerciseSchema";
import { useRouter } from "expo-router";
import { CircleHelpIcon } from "lucide-react-native";
import { useMemo, useState } from "react";
import { useTranslation } from "@/lib/i18n";

type Props = {
  exercise?: Exercise;
};

export default function ScoreOverview({ exercise }: Props) {
  const { t } = useTranslation();
  const [helpVisible, setHelpVisible] = useState(false);
  const router = useRouter();

  const daily = useDailyScore(exercise?.id ?? "");
  const globalScore = useDailyGlobalScore();
  const scoreMap = exercise ? daily.score : globalScore;

  // Last 30 calendar days, gap-filled so x spacing is time.
  const data = useMemo(() => {
    const end = new Date();
    const days: Record<string, number | null> = {};
    for (const day of eachDayOfInterval({ start: subDays(end, 29), end })) {
      const key = format(day, "yyyy-MM-dd");
      days[key] = scoreMap[key] ?? null;
    }
    return rangeSeries("1M", { daily: days, weekly: {}, monthly: {} });
  }, [scoreMap]);

  return (
    <>
      <TrendCard
        title={t("workout.score")}
        titleAccessory={
          <PressableScale
            onPress={() => {
              setHelpVisible(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={t("score.what")}
            hitSlop={12}
          >
            <Icon icon={CircleHelpIcon} size="sm" tone="textTertiary" />
          </PressableScale>
        }
        data={data}
        unit="%"
        goodDirection="up"
        emptyLabel={t("score.empty")}
        onExpand={() => {
          router.navigate(
            exercise
              ? `/app/(workout)/statistics/score/${exercise.id}`
              : "/app/(workout)/statistics/score",
          );
        }}
      />
      <SimpleDialog
        title={t("workout.score")}
        content={t("score.explain")}
        visible={helpVisible}
        onClose={() => {
          setHelpVisible(false);
        }}
      />
    </>
  );
}
