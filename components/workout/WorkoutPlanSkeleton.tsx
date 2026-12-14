import { StyleSheet, View } from "react-native";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";

/** The plan's title while it's being made, in place of WorkoutPlanHeader. */
export function WorkoutPlanHeaderSkeleton() {
  return (
    <View style={styles.header} accessibilityRole="progressbar" accessibilityLabel="Creating your personalised workout routine">
      <Text variant="title1">Workout</Text>
      <Text variant="subhead" tone="textSecondary" numberOfLines={2}>
        Creating your personalised workout routine…
      </Text>
    </View>
  );
}

/** The plan's days while it's being made: RoutineCard's shape, as placeholders. */
export function WorkoutRoutinesSkeleton() {
  return (
    <View style={styles.cards}>
      {Array.from({ length: 3 }, (_, i) => (
        <Surface key={i} style={styles.card}>
          <Skeleton style={styles.tag} />
          <Skeleton style={[styles.title, { width: i % 2 === 0 ? "55%" : "45%" }]} />
          <Skeleton style={styles.line} />
          <Skeleton style={[styles.line, { width: "70%" }]} />
          <Skeleton style={styles.button} />
        </Surface>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: space.xs,
    paddingTop: space.sm,
  },
  cards: {
    gap: space.md,
  },
  card: {
    gap: space.sm,
  },
  tag: {
    width: 56,
    height: 10,
  },
  title: {
    height: 20,
  },
  line: {
    width: "90%",
    height: 13,
  },
  button: {
    width: "100%",
    height: 36,
    marginTop: space.sm,
  },
});
