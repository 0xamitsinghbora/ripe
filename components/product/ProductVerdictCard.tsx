import { StyleSheet, View } from "react-native";
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, type LucideIcon } from "lucide-react-native";

import Icon from "@/components/ui/Icon";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import type { ColorName } from "@/lib/ui/getColor";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { verdictHeadline, type ProductVerdict, type VerdictLevel, type VerdictReason } from "@/shared/nutrition/productVerdict";

type Props = {
  name: string;
  verdict: ProductVerdict;
};

const LEVEL_TONE: Record<VerdictLevel, ColorName> = {
  good: "success",
  okay: "warning",
  limit: "danger",
  avoid: "danger",
};

const REASON_ICON: Record<VerdictReason["kind"], { icon: LucideIcon; tone: ColorName }> = {
  minus: { icon: CircleAlertIcon, tone: "danger" },
  plus: { icon: CircleCheckIcon, tone: "success" },
  note: { icon: InfoIcon, tone: "textSecondary" },
};

/** The verdict on a scanned product: a headline in its colour, then each reason. */
export default function ProductVerdictCard({ name, verdict }: Props) {
  const { color } = useColors();
  const tone = LEVEL_TONE[verdict.level];

  return (
    <Surface style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text variant="subhead" tone="textSecondary" numberOfLines={2}>
            {name}
          </Text>
          <Text variant="title2" tone={tone} accessibilityRole="header">
            {verdictHeadline(verdict.level)}
          </Text>
        </View>
        <View
          style={[styles.score, { backgroundColor: color(tone, 0.12) }]}
          accessible
          accessibilityLabel={`Health score ${String(verdict.healthScore)} out of 100`}
        >
          <Text variant="headline" tone={tone} numeric>
            {verdict.healthScore}
          </Text>
          <Text variant="caption" tone="textSecondary">
            /100
          </Text>
        </View>
      </View>

      {verdict.reasons.length > 0 ? (
        <View style={styles.reasons}>
          {verdict.reasons.map((reason) => {
            const { icon, tone: reasonTone } = REASON_ICON[reason.kind];
            return (
              <View key={reason.text} style={styles.reason}>
                <Icon icon={icon} size="sm" tone={reasonTone} />
                <Text variant="body" style={styles.reasonText}>
                  {reason.text}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  headerText: {
    flex: 1,
    gap: space.xs,
  },
  score: {
    minWidth: 56,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    alignItems: "center",
  },
  reasons: {
    gap: space.md,
  },
  reason: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
  },
  reasonText: {
    flex: 1,
  },
});
