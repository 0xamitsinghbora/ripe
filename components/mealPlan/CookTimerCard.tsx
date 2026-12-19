import { TimerIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ProgressRing from "@/components/ui/ProgressRing";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { formatTimer } from "@/lib/mealPlan/stepTimer";
import { useCookTimer } from "@/lib/mealPlan/useCookTimer";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = { seconds: number; stepNumber: number; isCurrent: boolean };

const STATUS = { idle: "Timer", running: "Running", paused: "Paused", done: "Time’s up" } as const;

/** The timer a step asks for. It stays in sight on other steps once it's started. */
export default function CookTimerCard({ seconds, stepNumber, isCurrent }: Props) {
  const { color } = useColors();
  const { status, remaining, progress, start, pause, reset } = useCookTimer(seconds);
  if (!isCurrent && status === "idle") return null;

  const isDone = status === "done";
  const label = isDone ? "Clear" : status === "running" ? "Pause" : status === "paused" ? "Resume" : "Start";
  return (
    <Surface style={styles.card}>
      <ProgressRing progress={progress} size={64} strokeWidth={6}>
        <TimerIcon size={20} strokeWidth={2} color={color("text")} />
      </ProgressRing>
      <View style={styles.text} accessibilityLiveRegion={isDone ? "assertive" : "none"}>
        <Text variant="title1" weight="800" numeric>
          {formatTimer(remaining)}
        </Text>
        <Text variant="caption" tone="textSecondary">
          {isCurrent ? STATUS[status] : `Step ${stepNumber} · ${STATUS[status]}`}
        </Text>
      </View>
      <Button size="sm" variant="secondary" onPress={isDone ? reset : status === "running" ? pause : start}>
        {label}
      </Button>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0 },
});
