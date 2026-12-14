import Icon from "@/components/ui/Icon";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatWeight } from "@/lib/units/localization";
import type { ProfileData } from "@/shared/domain";
import { formatInteger } from "@/shared/math";
import { ArrowRightIcon, InfoIcon } from "lucide-react-native";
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
 * The screen's one card: where you are, where you're headed, and what you
 * burn. The explanation of the burn waits behind a tap instead of filling it.
 */
export default function ProfileBodySummary({
  data,
  trendWeight,
  burn,
}: Props) {
  const { color } = useColors();
  const [explained, setExplained] = useState(false);

  const goalLabels: Record<string, string> = {
    lose: "Fat loss",
    maintain: "Maintenance",
    gain: "Muscle gain",
  };
  const goalLabel = goalLabels[data.goal] ?? data.goal;
  const goalWeight = data.phases?.at(0)?.targetWeight ?? data.targetWeight;
  const showGoalWeight = data.goal !== "maintain";

  return (
    <Surface padding="lg" style={styles.card}>
      <View style={[styles.tag, { backgroundColor: color("accentSoft") }]}>
        <Text variant="caption" tone="accent" weight="600">
          {goalLabel}
        </Text>
      </View>

      <View style={styles.weights}>
        <Text variant="title1" numeric selectable>
          {formatWeight(trendWeight ?? data.weight, data.measurementSystem)}
        </Text>
        {showGoalWeight ? (
          <>
            <Icon icon={ArrowRightIcon} size="md" tone="textTertiary" />
            <Text variant="title1" numeric selectable tone="textSecondary">
              {formatWeight(goalWeight, data.measurementSystem)}
            </Text>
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
          style={[styles.burn, { borderTopColor: color("border") }]}
        >
          <View style={styles.burnLine}>
            <Text variant="body" numeric style={styles.burnText}>
              {`Burns ~${formatInteger(burn.kcal)} kcal a day`}
            </Text>
            <Text variant="subhead" tone="textTertiary">
              {burn.isMeasured ? "Measured" : "Estimated"}
            </Text>
            <Icon icon={InfoIcon} size="sm" tone="textTertiary" />
          </View>
          {explained ? (
            <Text variant="subhead" tone="textSecondary">
              {burn.isMeasured ? "Measured from your weigh-ins and logged meals. Updates daily." : "Estimated from your profile. A few weigh-ins a week and logged meals turn it into a measurement."}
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
  tag: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 2,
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
    flexShrink: 1,
  },
});
