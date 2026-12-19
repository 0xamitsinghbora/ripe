import { CheckIcon, LoaderIcon } from "lucide-react-native";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import ProgressRing from "./ProgressRing";
import Surface from "./Surface";
import Text from "./Text";
import Title from "./Title";

type Props = {
  title: string;
  steps: string[];
  /** How many are finished; the next one spins. */
  done: number;
  note?: string;
};

function Spinner() {
  const { color } = useColors();
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.set(withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1, false));
    return () => {
      cancelAnimation(turn);
    };
  }, [turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Animated.View style={spin}>
      <LoaderIcon size={22} strokeWidth={2.5} color={color("text")} />
    </Animated.View>
  );
}

/** A plan being made: how far along it is, and the step it's on. */
export default function MakingSteps({ title, steps, done, note }: Props) {
  const { color } = useColors();
  return (
    <View style={styles.container} accessibilityRole="progressbar" accessibilityLabel={title}>
      <View style={styles.top}>
        <ProgressRing progress={done / steps.length} size={120} strokeWidth={10}>
          <Text variant="title2" numeric>
            {`${Math.round((done / steps.length) * 100)}%`}
          </Text>
        </ProgressRing>
        <Title size="question">{title}</Title>
      </View>
      <Surface style={styles.card}>
        {steps.map((step, i) => (
          <View key={step} style={styles.row}>
            {i < done ? (
              <View style={[styles.mark, { backgroundColor: color("accent") }]}>
                <CheckIcon size={13} strokeWidth={3} color={color("onAccent")} />
              </View>
            ) : i === done ? (
              <Spinner />
            ) : (
              <View style={[styles.mark, styles.pending, { borderColor: color("grabber") }]} />
            )}
            <Text variant="callout" weight="600" tone={i > done ? "textSecondary" : "text"} style={styles.label}>
              {step}
            </Text>
          </View>
        ))}
      </Surface>
      {note ? (
        <Text variant="caption" tone="textSecondary" style={styles.note}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: "center", gap: space["2xl"], paddingBottom: space["4xl"] },
  top: { alignItems: "center", gap: space.lg },
  card: { gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  mark: { width: 22, height: 22, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  pending: { borderWidth: 2 },
  label: { flex: 1, minWidth: 0 },
  note: { textAlign: "center" },
});
