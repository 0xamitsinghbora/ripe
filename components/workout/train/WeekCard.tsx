import { CheckIcon, DumbbellIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { WEEKDAY_LETTERS, WEEKDAY_NAMES } from "@/lib/utils/weekdays";
import type { DayStatus, WeekDay } from "@/lib/workout/weekStatus";

const WORDS: Record<DayStatus, string> = { done: "Done", today: "Today", plan: "Plan", rest: "Rest", free: "" };

/** The week at a glance: done in ink, today ringed, planned in the training colour. */
export default function WeekCard({ days }: { days: readonly WeekDay[] }) {
  const { color } = useColors();
  const train = useColorFamily("train");

  return (
    <Surface style={styles.card}>
      {days.map(({ weekday, status, isToday }) => (
        <View
          key={weekday}
          style={styles.day}
          accessible
          accessibilityLabel={[WEEKDAY_NAMES[weekday], WORDS[status], isToday && status !== "today" ? "today" : ""]
            .filter(Boolean)
            .join(", ")}
        >
          <Text variant="caption" tone={isToday ? "text" : "textSecondary"} weight={isToday ? "700" : "500"}>
            {WEEKDAY_LETTERS[weekday]}
          </Text>
          <View
            style={[
              styles.circle,
              status === "done"
                ? { backgroundColor: color("accent") }
                : status === "today"
                  ? { backgroundColor: color("surface"), borderWidth: 2, borderColor: color("text") }
                  : { backgroundColor: status === "plan" ? train.tint : color("fill") },
            ]}
          >
            {status === "done" ? (
              <CheckIcon size={16} strokeWidth={3} color={color("onAccent")} />
            ) : status === "today" ? (
              <DumbbellIcon size={16} color={color("text")} />
            ) : status === "plan" ? (
              <DumbbellIcon size={16} color={train.ink} />
            ) : null}
          </View>
          <Text variant="overline" weight="600" tone="textSecondary" style={styles.word} maxFontSizeMultiplier={1.2}>
            {WORDS[status]}
          </Text>
        </View>
      ))}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: space.md },
  day: { flex: 1, alignItems: "center", gap: space.xs },
  circle: { width: 36, height: 36, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  word: { textTransform: "none", letterSpacing: 0 },
});
