import StatisticsTimeFrameSelector from "@/components/workout/statistics/StatisticsTimeFrameSelector";
import StatisticsTypeSelector from "@/components/workout/statistics/StatisticsTypeSelector";
import Button from "@/components/workout/ui/Button";
import Chart from "@/components/workout/ui/Chart";
import SafeArea from "@/components/workout/ui/SafeArea";
import Title from "@/components/workout/ui/Title";
import { useWorkoutContext } from "@/context/WorkoutContext";
import getColor from "@/lib/workout/getColor";
import { lookup } from "@/lib/workout/utils/safeAccess";
import useDailyGlobalScore from "@/lib/workout/hooks/score/global/useDailyGlobalScore";
import useMonthlyGlobalScore from "@/lib/workout/hooks/score/global/useMonthlyGlobalScore";
import useWeeklyGlobalScore from "@/lib/workout/hooks/score/global/useWeeklyGlobalScore";
import useDailyScore from "@/lib/workout/hooks/score/useDailyScore";
import useMonthlyScore from "@/lib/workout/hooks/score/useMonthlyScore";
import useWeeklyScore from "@/lib/workout/hooks/score/useWeeklyScore";
import type {
  StatisticsType,
  TimeFrame,
} from "@/lib/workout/statisticsTypes";
import { format, parseISO } from "date-fns";
import { Href, useRouter } from "expo-router";
import { ChevronLeftIcon } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Dimensions, StyleSheet, View } from "react-native";

type Props = {
  /** Exercise id, or undefined for the overall (all-exercise) score. */
  exerciseId?: string;
};

export default function ScoreStatistics({ exerciseId }: Props) {
  const { workoutData } = useWorkoutContext();

  const [selectedTimeFrame, setSelectedTimeFrame] = useState<TimeFrame>("7D");
  const [selectedType, setSelectedType] = useState<StatisticsType>("score");
  const [chartHeight, setChartHeight] = useState<number>(0);

  const exercise = exerciseId
    ? lookup(workoutData.exercises, exerciseId)
    : undefined;

  const dailyData = useDailyScore(exerciseId);
  const weeklyData = useWeeklyScore(exerciseId);
  const monthlyData = useMonthlyScore(exerciseId);

  const dailyGlobal = useDailyGlobalScore();
  const weeklyGlobal = useWeeklyGlobalScore();
  const monthlyGlobal = useMonthlyGlobalScore();

  const { width } = Dimensions.get("window");

  const dataMap = useMemo<Record<string, number | null>>(() => {
    if (selectedTimeFrame === "7D" || selectedTimeFrame === "1M") {
      return selectedType === "score"
        ? exerciseId
          ? dailyData.score
          : dailyGlobal
        : exerciseId
          ? dailyData.oneRepMax
          : {};
    } else if (selectedTimeFrame === "3M") {
      return selectedType === "score"
        ? exerciseId
          ? weeklyData.score
          : weeklyGlobal
        : exerciseId
          ? weeklyData.oneRepMax
          : {};
    }
    // "1Y" and "All"
    return selectedType === "score"
      ? exerciseId
        ? monthlyData.score
        : monthlyGlobal
      : exerciseId
        ? monthlyData.oneRepMax
        : {};
  }, [
    selectedTimeFrame,
    selectedType,
    exerciseId,
    dailyData,
    weeklyData,
    monthlyData,
    dailyGlobal,
    weeklyGlobal,
    monthlyGlobal,
  ]);

  const chartData = useMemo(() => {
    return Object.entries(dataMap)
      .sort(([a], [b]) => parseISO(a).getTime() - parseISO(b).getTime())
      .reduce<Record<string, number | null>>((acc, [key, val]) => {
        const date = parseISO(key);
        const labelFormat =
          selectedTimeFrame === "7D" ||
          selectedTimeFrame === "1M" ||
          selectedTimeFrame === "3M"
            ? "MMM dd"
            : "MMM yyyy";
        acc[format(date, labelFormat)] = val;
        return acc;
      }, {});
  }, [dataMap, selectedTimeFrame]);

  const numPointsVisible = useMemo(() => {
    const len = Object.keys(chartData).length;
    if (selectedTimeFrame === "7D") return 7;
    if (selectedTimeFrame === "1M") return 30;
    if (selectedTimeFrame === "3M") return 12;
    if (selectedTimeFrame === "1Y") return 12;
    // "All"
    return len === 1 ? 2 : len;
  }, [chartData, selectedTimeFrame]);

  const pointsPerLabel = useMemo(() => {
    const len = Object.keys(chartData).length;
    if (selectedTimeFrame === "7D") return 2;
    if (selectedTimeFrame === "1M") return 7;
    if (selectedTimeFrame === "3M") return 3;
    if (selectedTimeFrame === "1Y") return 3;
    // "All"
    return 3 * Math.round(1 + len / 365);
  }, [chartData, selectedTimeFrame]);

  const router = useRouter();

  return (
    <SafeArea style={styles.container}>
      <View style={styles.headerContainer}>
        <View style={styles.titleContainer}>
          <Button
            variant="ghost"
            text={false}
            accessibilityLabel="Go back"
            containerStyle={styles.backButtonContainer}
            pressableStyle={styles.backButtonPressable}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/app" as Href);
              }
            }}
          >
            <ChevronLeftIcon color={getColor("foreground")} />
          </Button>
          <Title style={styles.title} numberOfLines={1}>
            {exercise ? exercise.name : "Overall"}
          </Title>
        </View>
        <StatisticsTimeFrameSelector
          selectedTimeFrame={selectedTimeFrame}
          setSelectedTimeFrame={setSelectedTimeFrame}
        />
      </View>

      <View
        style={{ flex: 1 }}
        onLayout={(e) => { setChartHeight(e.nativeEvent.layout.height); }}
      >
        <Chart
          data={chartData}
          width={width}
          height={chartHeight}
          pointsPerLabel={pointsPerLabel}
          numPointsVisible={numPointsVisible}
          tooltipWidth={110}
        />
      </View>

      {exerciseId && (
        <StatisticsTypeSelector
          selectedType={selectedType}
          setSelectedType={setSelectedType}
        />
      )}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 0,
    justifyContent: "space-between",
  },
  headerContainer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 16,
  },
  titleContainer: {
    position: "relative",
  },
  backButtonContainer: {
    position: "absolute",
    zIndex: 1,
    left: -8,
    top: "50%",
    transform: [{ translateY: "-50%" }],
    borderRadius: 999,
  },
  backButtonPressable: {
    padding: 8,
    borderRadius: 999,
  },
  title: {
    textAlign: "center",
    paddingHorizontal: 42,
  },
});
