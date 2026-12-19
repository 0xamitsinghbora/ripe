import { CheckIcon, LoaderIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import ProgressRing from "@/components/ui/ProgressRing";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { activeLifestyleConditions } from "@/shared/domain";
import OnboardingPlan from "./OnboardingPlan";

/** About 1.7 s in all: long enough to read as work, short enough not to wait. */
const STAGE_MS = 340;
/** The step slides in first; ticking the list during the slide loses the first ticks. */
const START_AFTER_SLIDE_MS = 350;
const STAGES = 5;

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

export default function OnboardingCreatingPlan() {
  const { color } = useColors();
  const { data, hasCreatedPlan, setHasCreatedPlan } = useOnboardingContext();
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (hasCreatedPlan) return;
    if (done === STAGES) {
      setHasCreatedPlan(true);
      return;
    }
    const timer = setTimeout(
      () => {
        setDone((n) => n + 1);
      },
      done === 0 ? START_AFTER_SLIDE_MS + STAGE_MS : STAGE_MS,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [done, hasCreatedPlan, setHasCreatedPlan]);

  if (hasCreatedPlan) return <OnboardingPlan />;

  const hasPcos = activeLifestyleConditions(data).includes("pcos");
  const stages = [
    "Worked out what your body uses",
    hasPcos ? "Set a safe pace for PCOS" : "Set a safe pace",
    "Picked your protein target",
    "Balanced your carbs and fat",
    "Matched your workouts to your week",
  ];

  return (
    <View style={styles.container}>
      <View style={styles.top}>
        <ProgressRing progress={done / STAGES} size={120} strokeWidth={10}>
          <Text variant="title2" numeric>
            {`${Math.round((done / STAGES) * 100)}%`}
          </Text>
        </ProgressRing>
        <Title size="question">Making your plan</Title>
      </View>
      <Surface style={styles.card}>
        {stages.map((stage, i) => (
          <View key={stage} style={styles.row}>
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
              {stage}
            </Text>
          </View>
        ))}
      </Surface>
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
});
