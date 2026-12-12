import SegmentedControl from "@/components/ui/SegmentedControl";
import TrendStatisticsScreen from "@/components/workout/charts/TrendStatisticsScreen";
import { useWorkoutContext } from "@/context/WorkoutContext";
import useWeightUnit from "@/lib/units/useWeightUnit";
import useDailyGlobalScore from "@/lib/workout/hooks/score/global/useDailyGlobalScore";
import useMonthlyGlobalScore from "@/lib/workout/hooks/score/global/useMonthlyGlobalScore";
import useWeeklyGlobalScore from "@/lib/workout/hooks/score/global/useWeeklyGlobalScore";
import useDailyScore from "@/lib/workout/hooks/score/useDailyScore";
import useMonthlyScore from "@/lib/workout/hooks/score/useMonthlyScore";
import useWeeklyScore from "@/lib/workout/hooks/score/useWeeklyScore";
import type { StatisticsType } from "@/lib/workout/statisticsTypes";
import { lookup } from "@/lib/workout/utils/safeAccess";
import { useMemo, useState } from "react";
import { useTranslation } from "@/lib/i18n";

type Props = {
  /** Exercise id, or undefined for the overall (all-exercise) score. */
  exerciseId?: string;
};

export default function ScoreStatistics({ exerciseId }: Props) {
  const { t } = useTranslation();
  const { workoutData } = useWorkoutContext();
  const weightUnit = useWeightUnit();
  const [type, setType] = useState<StatisticsType>("score");
  const typeLabels: Record<StatisticsType, string> = {
    score: t("workout.score"),
    oneRepMax: t("score.oneRepMax"),
  };

  const exercise = exerciseId ? lookup(workoutData.exercises, exerciseId) : undefined;

  const daily = useDailyScore(exerciseId);
  const weekly = useWeeklyScore(exerciseId);
  const monthly = useMonthlyScore(exerciseId);
  const dailyGlobal = useDailyGlobalScore();
  const weeklyGlobal = useWeeklyGlobalScore();
  const monthlyGlobal = useMonthlyGlobalScore();

  const buckets = useMemo(() => {
    if (!exerciseId) {
      return { daily: dailyGlobal, weekly: weeklyGlobal, monthly: monthlyGlobal };
    }
    return { daily: daily[type], weekly: weekly[type], monthly: monthly[type] };
  }, [exerciseId, type, daily, weekly, monthly, dailyGlobal, weeklyGlobal, monthlyGlobal]);

  return (
    <TrendStatisticsScreen
      title={exercise ? exercise.name : t("score.overall")}
      buckets={buckets}
      unit={type === "score" ? "%" : weightUnit}
      goodDirection="up"
      emptyLabel={t("score.emptyStats")}
      controls={
        exerciseId ? (
          <SegmentedControl
            options={Object.values(typeLabels)}
            selectedOption={typeLabels[type]}
            onChange={(label) => {
              setType(label === typeLabels.score ? "score" : "oneRepMax");
            }}
          />
        ) : undefined
      }
      footnote={
        type === "score"
          ? t("score.footScore")
          : t("score.footOrm")
      }
    />
  );
}
