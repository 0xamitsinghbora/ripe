import { StyleSheet, View } from "react-native";
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, type LucideIcon } from "lucide-react-native";

import Icon from "@/components/ui/Icon";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import type { ColorName } from "@/lib/ui/getColor";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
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

/** Color-coded bento verdict card on a scanned product: verdict headline, score, and reasons. */
export default function ProductVerdictCard({ name, verdict }: Props) {
  const { color } = useColors();
  const tone = LEVEL_TONE[verdict.level];

  return (
    <Surface
      padding="none"
      style={[styles.card, { borderColor: color(tone, 0.36) }]}
    >
      <View
        style={[
          styles.heroBand,
          {
            backgroundColor: color(tone, 0.12),
            borderBottomColor: color(tone, 0.24),
          },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text variant="overline" tone={tone}>
              Product verdict
            </Text>
            <Title variant="title1" serif tone={tone} accessibilityRole="header">
              {verdictHeadline(verdict.level)}
            </Title>
            <Text variant="subhead" weight="600" numberOfLines={2}>
              {name}
            </Text>
          </View>
          <View
            style={[
              styles.score,
              {
                backgroundColor: color("surface"),
                borderColor: color(tone, 0.45),
              },
            ]}
            accessible
            accessibilityLabel={`Health score ${String(verdict.healthScore)} out of 100`}
          >
            <Text variant="title2" tone={tone} numeric>
              {verdict.healthScore}
            </Text>
            <Text variant="caption" tone="textSecondary">
              /100
            </Text>
          </View>
        </View>
      </View>

      {verdict.reasons.length > 0 ? (
        <View style={styles.reasons}>
          {verdict.reasons.map((reason) => {
            const { icon, tone: reasonTone } = REASON_ICON[reason.kind];
            return (
              <View
                key={reason.text}
                style={[styles.reason, { backgroundColor: color("fill") }]}
              >
                <View style={[styles.reasonBadge, { backgroundColor: color(reasonTone, 0.14) }]}>
                  <Icon icon={icon} size="sm" tone={reasonTone} />
                </View>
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
    overflow: "hidden",
  },
  heroBand: {
    padding: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
    minWidth: space["4xl"] + space.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    ...continuousCurve,
  },
  reasons: {
    padding: space.lg,
    gap: space.sm,
  },
  reason: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    ...continuousCurve,
  },
  reasonBadge: {
    width: space["2xl"] + space.xs,
    height: space["2xl"] + space.xs,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.xs / 2,
  },
  reasonText: {
    flex: 1,
  },
});
