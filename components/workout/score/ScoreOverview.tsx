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

type Props = {
  exercise?: Exercise;
};

export default function ScoreOverview({ exercise }: Props) {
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
        title="Score"
        titleAccessory={
          <PressableScale
            onPress={() => {
              setHelpVisible(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="What is score?"
            hitSlop={12}
          >
            <Icon icon={CircleHelpIcon} size="sm" tone="textTertiary" />
          </PressableScale>
        }
        data={data}
        unit="%"
        goodDirection="up"
        emptyLabel="Log this exercise to see your score"
        onExpand={() => {
          router.navigate(
            exercise
              ? `/app/(workout)/statistics/score/${exercise.id}`
              : "/app/(workout)/statistics/score",
          );
        }}
      />
      <SimpleDialog
        title="Score"
        content="Your score shows how strong you are for your body weight. It’s your max lift divided by your body weight, shown as a percent."
        visible={helpVisible}
        onClose={() => {
          setHelpVisible(false);
        }}
      />
    </>
  );
}
