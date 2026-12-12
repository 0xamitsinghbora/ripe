import { ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import { LucideProps } from "lucide-react-native";
import PressableScale from "../ui/PressableScale";
import Surface from "../ui/Surface";
import AnimatedNumber from "../ui/AnimatedNumber";
import Text from "../ui/Text";
import WithSkeleton from "../ui/WithSkeleton";
import { radius, space } from "@/lib/ui/tokens";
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
  onPress?: () => void;
};

/** Cal AI "Calories 741" tile: icon tile + label + big number. */
export default function MealSummaryCardBig({ item, loading, onPress }: Props) {
  const { color } = useColors();
  const card = (
    <Surface padding="md" style={styles.card}>
      <View style={[styles.icon, { backgroundColor: color("fill") }]}>
        <item.Icon size={24} strokeWidth={2} color={item.color} />
      </View>
      <View style={styles.text}>
        <Text variant="subhead" tone="textSecondary">
          {item.label}
        </Text>
        <WithSkeleton loading={loading} skeletonStyle={{ height: 28, width: 110, borderRadius: radius.sm }}>
          <View style={styles.valueRow}>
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

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    gap: 2,
  },
  valueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
});
