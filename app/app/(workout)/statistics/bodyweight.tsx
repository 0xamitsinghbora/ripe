import StatisticsTimeFrameSelector from "@/components/workout/statistics/StatisticsTimeFrameSelector";
import Button from "@/components/workout/ui/Button";
import Chart from "@/components/workout/ui/Chart";
import SafeArea from "@/components/workout/ui/SafeArea";
import Title from "@/components/workout/ui/Title";
import useDailyBodyweight from "@/lib/workout/hooks/bodyweight/useDailyBodyweight";
import useMonthlyBodyweight from "@/lib/workout/hooks/bodyweight/useMonthlyBodyweight";
import useWeeklyBodyweight from "@/lib/workout/hooks/bodyweight/useWeeklyBodyweight";
import getColor from "@/lib/workout/getColor";
import type { TimeFrame } from "@/lib/workout/statisticsTypes";
import { format, parseISO } from "date-fns";
import { ChevronLeftIcon } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Dimensions, StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";

export default function BodyweightStatisticsScreen() {
  const [selectedTimeFrame, setSelectedTimeFrame] = useState<TimeFrame>("7D");
  const [chartHeight, setChartHeight] = useState<number>(0);

  const dailyBodyweight = useDailyBodyweight();
  const weeklyBodyweight = useWeeklyBodyweight();
  const monthlyBodyweight = useMonthlyBodyweight();

  const { width } = Dimensions.get("window");

  const dataMap = useMemo<Record<string, number | null>>(() => {
    if (selectedTimeFrame === "7D" || selectedTimeFrame === "1M") {
      return dailyBodyweight;
    } else if (selectedTimeFrame === "3M") {
      return weeklyBodyweight;
    }
    // "1Y" or "All"
    return monthlyBodyweight;
  }, [selectedTimeFrame, dailyBodyweight, weeklyBodyweight, monthlyBodyweight]);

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
            Bodyweight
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
  },
});
