import ScoreStatistics from "@/components/workout/statistics/ScoreStatistics";
import { useLocalSearchParams } from "expo-router";

export default function ExerciseScoreStatisticsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <ScoreStatistics exerciseId={id} />;
}
