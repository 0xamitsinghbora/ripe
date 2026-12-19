import { StyleSheet, View } from "react-native";
import { MEAL_TYPE_LABELS } from "@/components/mealPlan/planOptions";
import { WEEKDAY_NAMES } from "@/lib/utils/weekdays";
import TickCircle from "@/components/mealPlan/TickCircle";
import ListSection from "@/components/ui/ListSection";
import PressableRow from "@/components/ui/PressableRow";
import Text from "@/components/ui/Text";
import { dayKey } from "@/lib/mealPlan/planDay";
import { formatPrepTask, type weekPrep } from "@/lib/mealPlan/prep";
import type usePrepTicks from "@/lib/mealPlan/usePrepTicks";
import useFoodName from "@/lib/mealPlan/useFoodName";
import { space } from "@/lib/ui/tokens";

type Props = {
  title: string;
  evening: ReturnType<typeof weekPrep>[number];
  ticks: ReturnType<typeof usePrepTicks>;
};

/** What to soak, set or marinate on one evening. */
export default function PrepEvening({ title, evening: { date, tasks }, ticks }: Props) {
  const foodName = useFoodName();
  return (
    <ListSection title={title}>
      {tasks.map((task) => {
        const key = `evening:${dayKey(date)}:${task.kind}:${task.food}`;
        const isDone = ticks.isDone(key);
        const meal = task.mealType ? (MEAL_TYPE_LABELS[task.mealType] ?? task.mealType).toLowerCase() : "";
        return (
          <PressableRow
            key={key}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isDone }}
            onPress={() => {
              ticks.toggle(key);
            }}
            style={styles.row}
          >
            <TickCircle state={isDone ? "done" : "open"} />
            <View style={styles.text}>
              <Text weight="600" tone={isDone ? "textSecondary" : "text"}>
                {formatPrepTask(task.kind, foodName(task.food))}
              </Text>
              <Text variant="caption" tone="textSecondary">
                {`For ${WEEKDAY_NAMES[task.date.getDay()]} ${meal}`.trim()}
              </Text>
            </View>
          </PressableRow>
        );
      })}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
