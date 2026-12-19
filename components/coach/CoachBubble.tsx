import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Text from "@/components/ui/Text";
import { parseBold } from "@/lib/coach/richText";
import { radius, shadowFor, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const ROUND = 22;
/** The corner next to whoever is speaking. */
const TAIL = 6;

/** One turn of the conversation: the user's in ink on the right, the coach's on a card on the left. */
export default function CoachBubble({ from, text }: { from: "user" | "coach"; text: string }) {
  const { color, scheme } = useColors();
  if (from === "user") {
    return (
      <View style={[styles.bubble, styles.user, { backgroundColor: color("accent") }]}>
        <Text variant="callout" weight="500" color={color("onAccent")} selectable>
          {text}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.bubble, styles.coach, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}>
      <Text variant="callout" selectable>
        {parseBold(text).map((run, i) => (
          <Text key={`${i}-${run.text}`} variant="callout" weight={run.bold ? "700" : "500"}>
            {run.text}
          </Text>
        ))}
      </Text>
    </View>
  );
}

/** Three dots in a coach bubble while the answer is on its way. Still with reduced motion. */
export function CoachTyping() {
  const { color, scheme } = useColors();
  return (
    <View
      accessible
      accessibilityLabel="The coach is answering"
      style={[styles.bubble, styles.coach, styles.dots, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}
    >
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * 150} />
      ))}
    </View>
  );
}

function Dot({ delay }: { delay: number }) {
  const { color } = useColors();
  const reduceMotion = useReducedMotion();
  const lift = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    lift.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(withTiming(-3, { duration: 250 }), withTiming(0, { duration: 250 }), withTiming(0, { duration: 300 })),
          -1,
        ),
      ),
    );
  }, [delay, lift, reduceMotion]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: color("textTertiary") }, style]} />;
}

const styles = StyleSheet.create({
  bubble: { paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: ROUND, borderCurve: "continuous" },
  user: { alignSelf: "flex-end", maxWidth: "80%", borderBottomRightRadius: TAIL },
  coach: { alignSelf: "flex-start", maxWidth: "92%", borderBottomLeftRadius: TAIL },
  dots: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44 },
  dot: { width: 7, height: 7, borderRadius: radius.full },
});
