import { ChevronRightIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";
import { injurySwaps } from "@/lib/workout/injurySwaps";
import { WORKOUT_INJURIES, type WorkoutInjury } from "@/shared/domain";
import { useAdvance } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

const AREA: Record<WorkoutInjury, string> = {
  knee_pain: "Knees",
  lower_back_injury: "Lower back",
  shoulder_impingement: "Shoulders",
  wrist_elbow_pain: "Wrists or elbows",
};

/**
 * Joints that hurt. Unlike the health check, these never change the calories
 * or the goal: they only keep exercises that stress them out of the workouts.
 */
export default function OnboardingInjuries() {
  const { data, setData } = useOnboardingContext();
  const { color } = useColors();
  const injuries = data.injuries ?? [];
  const swaps = injurySwaps(injuries);

  return (
    <OnboardingStep
      title="Any joint pain or injuries?"
      description="We'll leave out exercises that stress them and use safer ones."
    >
      <View style={styles.container}>
        <View style={styles.areas}>
          {WORKOUT_INJURIES.map((injury) => (
            <Chip
              key={injury}
              label={AREA[injury]}
              selected={injuries.includes(injury)}
              onPress={() => {
                setData((prev) => {
                  const next = toggleInOrder(WORKOUT_INJURIES, prev.injuries, injury);
                  return { ...prev, injuries: next.length === 0 ? undefined : next };
                });
              }}
              style={styles.area}
            />
          ))}
        </View>
        {swaps.length > 0 ? (
          <Surface style={styles.card}>
            <Text variant="overline" tone="textSecondary">
              We&apos;ll adjust
            </Text>
            {swaps.map(({ from, to }) => (
              <View key={from} style={styles.swap} accessible accessibilityLabel={`${to} instead of ${from}`}>
                <Text variant="subhead" tone="textSecondary" style={[styles.side, styles.gone]}>
                  {from}
                </Text>
                <ChevronRightIcon size={16} color={color("textTertiary")} />
                <Text variant="subhead" weight="600" style={styles.side}>
                  {to}
                </Text>
              </View>
            ))}
          </Surface>
        ) : null}
      </View>
    </OnboardingStep>
  );
}

/** Answers "none" and moves on. Sits above Continue. */
export function NoInjuriesButton() {
  const { setData } = useOnboardingContext();
  const advance = useAdvance();
  return (
    <Button
      variant="secondary"
      size="lg"
      onPress={() => {
        setData((prev) => ({ ...prev, injuries: [] }));
        advance();
      }}
    >
      No joint pain or injuries
    </Button>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.lg },
  areas: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  area: { minHeight: 44 },
  card: { gap: space.md },
  swap: { flexDirection: "row", alignItems: "center", gap: space.sm },
  side: { flex: 1, minWidth: 0 },
  gone: { textDecorationLine: "line-through" },
});
