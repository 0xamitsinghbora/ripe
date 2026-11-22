import { StyleSheet, View } from "react-native";
import { useMemo } from "react";
import { addDays, startOfDay } from "date-fns";
import FlowLogo from "@/assets/svg/flow-logo.svg";
import getColor from "@/lib/ui/getColor";
import Text from "../ui/Text";
import { FlameIcon } from "lucide-react-native";
import Card from "../ui/Card";
import Button from "../ui/Button";
import { useAllMeals } from "@/lib/db/hooks";
import SafeArea from "../ui/SafeArea";

export default function HomeHeader() {
  const meals = useAllMeals();

  // Streak is computed locally: the number of consecutive days (counting back
  // from today) that have at least one non-deleted meal. Replaces the former
  // server-side getStreak query.
  const streak = useMemo(() => {
    const loggedDays = new Set<number>();
    for (const meal of meals) {
      if (meal.status === "deleted") continue;
      loggedDays.add(startOfDay(meal.createdAt).getTime());
    }

    let count = 0;
    let day = startOfDay(new Date());
    while (loggedDays.has(day.getTime())) {
      count += 1;
      day = startOfDay(addDays(day, -1));
    }
    return count;
  }, [meals]);

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <View style={styles.logoContainer}>
        <FlowLogo width={28} height={28} color={getColor("foreground")} />
        <Text size="28" weight="600">
          Flow
        </Text>
      </View>
      <Button variant="base" size="base">
        <Card style={styles.streakContainer}>
          <FlameIcon
            size={20}
            color={getColor("orange")}
            fill={getColor("orange")}
          />
          <Text weight="600">{streak}</Text>
        </Card>
      </Button>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
    backgroundColor: "transparent",
  },
  logoContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  streakContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: getColor("background"),
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 2,
    borderRadius: 999,
    minWidth: 56,
  },
});
