import { StyleSheet, View } from "react-native";
import { ArrowRightLeftIcon } from "lucide-react-native";

import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Skeleton from "@/components/ui/Skeleton";
import { space } from "@/lib/ui/tokens";
import type { ProductSwap } from "@/shared/nutrition/productSwaps";

type Props = {
  /** Null while they load. */
  swaps: ProductSwap[] | null;
};

/** "Try instead": better picks for the same need. Nothing when there are none. */
export default function ProductSwaps({ swaps }: Props) {
  if (swaps === null) {
    return (
      <View style={styles.loading} accessibilityLabel="Finding better picks">
        <Skeleton style={styles.titleSkeleton} />
        <Skeleton style={styles.rowSkeleton} />
        <Skeleton style={styles.rowSkeleton} />
      </View>
    );
  }
  if (swaps.length === 0) return null;

  return (
    <ListSection title="Try instead">
      {swaps.map((swap) => (
        <ListRow key={swap.name} icon={ArrowRightLeftIcon} title={swap.name} subtitle={swap.why} />
      ))}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  loading: {
    gap: space.sm,
  },
  titleSkeleton: {
    width: 96,
    height: 16,
  },
  rowSkeleton: {
    height: 56,
  },
});
