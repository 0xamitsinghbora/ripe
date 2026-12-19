import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { applyWeeklyAction, type WeeklyActionFollowUp } from "@/lib/progress/applyWeeklyAction";
import type { WeeklyInsight } from "@/lib/progress/weeklyInsight";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";

type Props = {
  insight: WeeklyInsight;
  onSkip: () => void;
  onDone: (next: WeeklyActionFollowUp["next"]) => void;
};

/** The week's one suggestion, done with a tap or put aside. */
export default function WeeklyOneThing({ insight, onSkip, onDone }: Props) {
  const { ink } = useColorFamily("protein");
  const { action } = insight;
  return (
    <Surface tint="protein" padding="lg" style={styles.card}>
      <Text variant="overline" color={ink}>
        One thing for this week
      </Text>
      <Text variant="headline" weight="800" color={ink}>
        {insight.title}
      </Text>
      <Text variant="subhead" color={ink}>
        {insight.body}
      </Text>
      {action ? (
        <View style={styles.actions}>
          <Button
            size="sm"
            onPress={() => {
              const { next } = applyWeeklyAction(action.action);
              haptic.success();
              if (next === "none") Toast.show({ text: "Done", variant: "success" });
              onDone(next);
            }}
          >
            {action.label}
          </Button>
          <Chip label="Not this week" accessibilityRole="button" onPress={onSkip} />
        </View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm, paddingTop: space.xs },
});
