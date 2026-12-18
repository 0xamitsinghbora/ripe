import { StyleSheet, View } from "react-native";
import ListSection from "@/components/ui/ListSection";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { radius, space } from "@/lib/ui/tokens";

type Props = {
  /** How many meal rows to sketch; the plan's meals a day when known. */
  meals?: number;
};

/**
 * The meal plan while it's being made: the same editorial title, bento totals
 * card, and meal rows as DietPlanView, as placeholders.
 */
export default function DietPlanSkeleton({ meals = 4 }: Props) {
  return (
    <View style={styles.section} accessibilityRole="progressbar" accessibilityLabel="Building your meal plan">
      <View style={styles.header}>
        <Title variant="title1" numberOfLines={1}>
          Today’s meals
        </Title>
        <Text variant="subhead" tone="textSecondary" numberOfLines={1}>
          Building your meal plan…
        </Text>
      </View>

      <Surface padding="md" style={styles.totalsCard}>
        <Skeleton style={{ height: 12, width: 108 }} />
        <Skeleton style={{ height: 26, width: "64%" }} />
        <Skeleton style={{ height: 6, width: "100%", borderRadius: radius.full }} />
      </Surface>

      <ListSection>
        {Array.from({ length: meals }, (_, i) => (
          <View key={i} style={styles.row}>
            <Skeleton style={styles.check} />
            <View style={styles.body}>
              <Skeleton style={styles.slot} />
              <Skeleton style={[styles.name, { width: i % 2 === 0 ? "78%" : "62%" }]} />
              <Skeleton style={styles.numbers} />
            </View>
          </View>
        ))}
      </ListSection>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  header: {
    gap: space.xs,
    paddingTop: space.xs,
  },
  totalsCard: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  check: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    marginTop: space.xs,
  },
  body: {
    flex: 1,
    gap: 6,
  },
  slot: {
    width: 64,
    height: 10,
  },
  name: {
    height: 16,
  },
  numbers: {
    width: 110,
    height: 13,
  },
});
