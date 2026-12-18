import { ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import { LucideProps } from "lucide-react-native";
import PressableScale from "../ui/PressableScale";
import Surface from "../ui/Surface";
import AnimatedNumber from "../ui/AnimatedNumber";
import Text from "../ui/Text";
import WithSkeleton from "../ui/WithSkeleton";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  item: {
    label: string;
    Icon: ComponentType<LucideProps>;
    color: string;
    value: number;
    unit: string;
  };
  loading: boolean;
  variant?: "compact" | "hero";
  onPress?: () => void;
};

/** Macro / quality summary tile in compact ("Protein / 71g") or hero ("Quality / 84") layout. */
export default function MealSummaryCard({ item, loading, variant = "compact", onPress }: Props) {
  const { color } = useColors();

  if (variant === "hero") {
    const card = (
      <Surface padding="md" style={styles.heroCard}>
        <View style={[styles.heroIcon, continuousCurve, { backgroundColor: color("fill") }]}>
          <item.Icon size={24} strokeWidth={2} color={item.color} />
        </View>
        <View style={styles.heroText}>
          <Text variant="subhead" tone="textSecondary">
            {item.label}
          </Text>
          <WithSkeleton loading={loading} skeletonStyle={{ height: 28, width: 110, borderRadius: radius.sm }}>
            <View style={styles.heroValueRow}>
              <AnimatedNumber variant="title1" value={Math.round(item.value)} />
              <Text variant="subhead" tone="textTertiary">
                {item.unit}
              </Text>
            </View>
          </WithSkeleton>
        </View>
      </Surface>
    );

    if (!onPress) return card;
    return (
      <PressableScale
        onPress={onPress}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${Math.round(item.value).toLocaleString()} ${item.unit} ${item.label}`}
      >
        {card}
      </PressableScale>
    );
  }

  return (
    <Surface padding="md" style={styles.card}>
      <Text variant="caption" tone="textSecondary">
        {item.label}
      </Text>
      <View style={styles.valueRow}>
        <View style={[styles.icon, continuousCurve, { backgroundColor: color("fill") }]}>
          <item.Icon size={13} strokeWidth={2.25} color={item.color} />
        </View>
        <WithSkeleton loading={loading} skeletonStyle={{ height: 16, width: 40, borderRadius: radius.sm }}>
          <AnimatedNumber variant="headline" value={Math.round(item.value)} suffix={item.unit.trim()} />
        </WithSkeleton>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    gap: space.sm,
  },
  valueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  icon: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  heroText: {
    gap: 2,
  },
  heroValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
});
