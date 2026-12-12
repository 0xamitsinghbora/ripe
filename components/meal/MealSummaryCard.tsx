import { ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import { LucideProps } from "lucide-react-native";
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
};

/** Small macro tile: "Protein / 🍗 71g". */
export default function MealSummaryCard({ item, loading }: Props) {
  const { color } = useColors();
  return (
    <Surface padding="md" style={styles.card}>
      <Text variant="caption" tone="textSecondary">
        {item.label}
      </Text>
      <View style={styles.valueRow}>
        <View style={[styles.icon, { backgroundColor: color("fill") }]}>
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
});
