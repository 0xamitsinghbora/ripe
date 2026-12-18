import Icon from "@/components/ui/Icon";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatWeight } from "@/lib/units/localization";
import type { ProfileData } from "@/shared/domain";
import { formatInteger } from "@/shared/math";
import { ArrowRightIcon, FlameIcon, InfoIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

type BurnInfo = {
  kcal: number;
  isMeasured: boolean;
};

type Props = {
  data: ProfileData;
  trendWeight?: number;
  burn?: BurnInfo;
};

/**
 * The screen's hero bento card: where you are, where you're headed, and what you
 * burn. The explanation of the burn waits behind a tap instead of filling it.
 */
export default function ProfileBodySummary({
  data,
  trendWeight,
  burn,
}: Props) {
  const { color } = useColors();
  const [explained, setExplained] = useState(false);

  const goalMeta: Record<string, { label: string; tone: "diet" | "recovery" | "workout" }> = {
    lose: { label: "Fat loss", tone: "diet" },
    maintain: { label: "Maintenance", tone: "recovery" },
    gain: { label: "Muscle gain", tone: "workout" },
  };
  const meta = goalMeta[data.goal] ?? { label: data.goal, tone: "diet" as const };
  const goalWeight = data.phases?.at(0)?.targetWeight ?? data.targetWeight;
  const showGoalWeight = data.goal !== "maintain";

  return (
    <Surface padding="lg" style={styles.card}>
      <View style={styles.topRow}>
        <View
          style={[
            styles.tag,
            continuousCurve,
            { backgroundColor: color(meta.tone, 0.16) },
          ]}
        >
          <Text variant="overline" color={color(meta.tone)}>
            {meta.label}
          </Text>
        </View>
        {burn ? (
          <View
            style={[
              styles.statusBadge,
              continuousCurve,
              {
                backgroundColor: burn.isMeasured
                  ? color("success", 0.16)
                  : color("fill"),
              },
            ]}
          >
            <Text
              variant="caption"
              weight="600"
              color={burn.isMeasured ? color("success") : color("textSecondary")}
            >
              {burn.isMeasured ? "Measured" : "Estimated"}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.weights}>
        <Title variant="title1" numeric selectable>
          {formatWeight(trendWeight ?? data.weight, data.measurementSystem)}
        </Title>
        {showGoalWeight ? (
          <>
            <Icon icon={ArrowRightIcon} size="md" tone="textTertiary" />
            <Title variant="title1" numeric selectable tone="textSecondary">
              {formatWeight(goalWeight, data.measurementSystem)}
            </Title>
          </>
        ) : null}
      </View>

      {/* What this body burns a day, learned from weigh-ins and logs. */}
      {burn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: explained }}
          onPress={() => {
            setExplained((v) => !v);
          }}
          style={[styles.burn, { borderTopColor: color("border", 0.7) }]}
        >
          <View style={styles.burnLine}>
            <FlameIcon size={15} color={color("diet")} />
            <Text variant="body" numeric style={styles.burnText}>
              {`Burns ~${formatInteger(burn.kcal)} kcal / day`}
            </Text>
            <Icon icon={InfoIcon} size="sm" tone="textTertiary" />
          </View>
          {explained ? (
            <Text variant="subhead" tone="textSecondary">
              {burn.isMeasured
                ? "Measured from your weigh-ins and logged meals. Updates daily."
                : "Estimated from your profile. A few weigh-ins a week and logged meals turn it into a measurement."}
            </Text>
          ) : null}
        </Pressable>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  tag: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  statusBadge: {
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  weights: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.md,
  },
  burn: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space.md,
    gap: space.xs,
  },
  burnLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  burnText: {
    flex: 1,
    minWidth: 0,
  },
});
