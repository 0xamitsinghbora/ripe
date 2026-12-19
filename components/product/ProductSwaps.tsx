import { StyleSheet, View } from "react-native";
import { ArrowRightLeftIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { ProductSwap } from "@/shared/nutrition/productSwaps";

type Props = {
  /** Null while they load. */
  swaps: ProductSwap[] | null;
  requiresAuth?: boolean;
  onSignedIn?: () => void;
};

/** "Try instead": better picks for the same need, or a sign-in cue when 401-gated. */
export default function ProductSwaps({ swaps, requiresAuth, onSignedIn }: Props) {
  const { color } = useColors();

  if (swaps === null) {
    return (
      <View style={styles.loading} accessibilityLabel="Finding better picks">
        <Skeleton style={styles.titleSkeleton} />
        <Skeleton style={styles.rowSkeleton} />
        <Skeleton style={styles.rowSkeleton} />
      </View>
    );
  }
  if (swaps.length === 0) {
    if (!requiresAuth) return null;
    return (
      <Surface style={styles.authCard}>
        <Text variant="subhead" tone="textSecondary">
          Sign in to unlock full Nutri-Score checks and healthier swaps.
        </Text>
        <Button
          variant="outline"
          size="sm"
          onPress={() => {
            openAuthSheet({
              reason: "Sign in to get full product verdicts and healthier swaps.",
              onSignedIn: () => {
                onSignedIn?.();
              },
            });
          }}
        >
          Sign in
        </Button>
      </Surface>
    );
  }

  return (
    <View style={styles.section}>
      <Text variant="overline" tone="textSecondary" style={styles.title}>
        Try instead
      </Text>
      <Surface padding="none" style={styles.card}>
        {swaps.map((swap, index) => (
          <View
            key={swap.name}
            style={[
              styles.row,
              index > 0 ? [styles.divider, { borderTopColor: color("border") }] : null,
            ]}
          >
            <View style={[styles.badge, { backgroundColor: color("success", 0.14) }]}>
              <Icon icon={ArrowRightLeftIcon} size="sm" tone="success" />
            </View>
            <View style={styles.rowText}>
              <Text variant="headline">{swap.name}</Text>
              <Text variant="subhead" tone="textSecondary">
                {swap.why}
              </Text>
            </View>
          </View>
        ))}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.sm,
  },
  title: {
    paddingHorizontal: space.xs,
  },
  card: {
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    padding: space.lg,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  badge: {
    width: space["2xl"] + space.sm,
    height: space["2xl"] + space.sm,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.xs / 2,
  },
  rowText: {
    flex: 1,
    gap: space.xs,
  },
  loading: {
    gap: space.sm,
  },
  titleSkeleton: {
    width: space["4xl"] * 2,
    height: space.lg,
  },
  rowSkeleton: {
    height: space["4xl"] + space.sm,
    borderRadius: radius.lg,
  },
  authCard: {
    gap: space.sm,
  },
});
