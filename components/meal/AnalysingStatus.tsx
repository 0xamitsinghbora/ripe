import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import ProgressRing from "../ui/ProgressRing";
import Text from "../ui/Text";
import { space } from "@/lib/ui/tokens";

const STAGES = [
  "Identifying foods…",
  "Estimating portions…",
  "Calculating nutrition…",
  "Almost there…",
] as const;
const STAGE_MS = 1600;

/**
 * Staged progress for meal analysis (Cal AI style) — a ring creeping toward
 * done and a status line that advances, instead of a bare spinner. The
 * percentage is an honest-looking estimate: it eases toward 90% and the real
 * result replaces this component when it lands.
 */
type Props = {
  /** Status lines, shown in turn; the last stays up. Defaults to meal analysis. */
  stages?: readonly string[];
  hint?: string;
};

export default function AnalysingStatus({
  stages = STAGES,
  hint = "You can leave. It keeps going in the background.",
}: Props = {}) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setElapsed((e) => e + 400);
    }, 400);
    return () => {
      clearInterval(id);
    };
  }, []);

  const stage = Math.min(Math.floor(elapsed / STAGE_MS), stages.length - 1);
  // Ease toward 0.9: fast at first, then slow — never claims to be finished.
  const progress = 0.9 * (1 - Math.exp(-elapsed / 4000));

  return (
    <View style={styles.row}>
      <ProgressRing progress={progress} size={44} strokeWidth={4}>
        <Text variant="caption" numeric>
          {Math.round(progress * 100)}%
        </Text>
      </ProgressRing>
      <View style={styles.text}>
        <Animated.View key={stage} entering={FadeInDown.duration(220)} exiting={FadeOutUp.duration(160)}>
          <Text variant="headline">{stages[stage]}</Text>
        </Animated.View>
        <Text variant="subhead" tone="textSecondary">
          {hint}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingBottom: space.lg,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
