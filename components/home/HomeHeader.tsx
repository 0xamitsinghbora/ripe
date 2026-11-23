import { StyleSheet, View } from "react-native";
import { useMemo } from "react";
import { addDays, startOfDay } from "date-fns";
import RipeLogo from "@/assets/svg/ripe-logo.svg";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
import Text from "../ui/Text";
import { FlameIcon } from "lucide-react-native";
import { useAllMeals } from "@/lib/db/hooks";
import SafeArea from "../ui/SafeArea";

export default function HomeHeader() {
  const meals = useAllMeals();
  const { color } = useColors();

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
        <RipeLogo width={26} height={26} color={color("text")} />
        <Text variant="title1">Ripe</Text>
      </View>
      <View style={[styles.streak, { backgroundColor: color("surface") }]}>
        <FlameIcon size={18} color={color("warning")} fill={color("warning")} />
        <Text variant="headline" numeric>
          {streak}
        </Text>
      </View>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: space.sm,
    paddingBottom: space.lg,
    backgroundColor: "transparent",
  },
  logoContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  streak: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    minWidth: 56,
    justifyContent: "center",
  },
});
