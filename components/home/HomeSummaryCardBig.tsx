import { ComponentType, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { ChevronRightIcon, LucideProps } from "lucide-react-native";
import {
  SharedValue,
  useDerivedValue,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import CircularProgress from "../ui/CircularProgress";
import PressableScale from "../ui/PressableScale";
import RTLMirror from "../ui/RTLMirror";
import Surface from "../ui/Surface";
import AnimatedNumber from "../ui/AnimatedNumber";
import Text from "../ui/Text";
import calcRatio from "@/lib/utils/calcRatio";
import { space, spring } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Props = {
  item: {
    name: string;
    value: number;
    target: number;
    Icon: ComponentType<LucideProps>;
    color: string;
  };
  progress: SharedValue<number>;
  /**
   * `left`: hero number is what remains ("1,448 Calories left"), flips to
   * "over" past the target. `total`: hero is the value with "/ target".
   */
  mode?: "left" | "total";
  onPress?: () => void;
  /**
   * Share over the target that still counts as on target, shown in the normal
   * color (a plan within its tolerance isn't "over"). Default 0.
   */
  overSlack?: number;
};

/** Cal AI hero card: huge number on the left, ring with icon on the right. */
export default function HomeSummaryCardBig({ item, progress, mode = "total", onPress, overSlack = 0 }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const ratio = calcRatio(item.value, item.target);
  const animatedRatio = useSharedValue(ratio);

  useEffect(() => {
    animatedRatio.value = withSpring(ratio, spring.smooth);
  }, [ratio, animatedRatio]);

  const itemProgress = useDerivedValue(() => animatedRatio.value * progress.value);

  const remaining = Math.round(item.target - item.value);
  const over = item.value > item.target * (1 + overSlack) && remaining < 0;
  const hero = mode === "left" ? Math.abs(remaining) : Math.round(item.value);
  const label =
    mode === "left" ? t(over ? "nutrition.over" : "nutrition.left", { name: item.name }) : item.name;
  const a11ySummary =
    mode === "total"
      ? `${hero.toLocaleString()} / ${item.target.toLocaleString()} ${label}`
      : `${hero.toLocaleString()} ${label}`;

  const card = (
      <Surface
        style={styles.card}
        accessible={!onPress}
        accessibilityRole={onPress ? undefined : "summary"}
        accessibilityLabel={onPress ? undefined : a11ySummary}
      >
        <View style={styles.text}>
          <View style={styles.valueRow}>
            <AnimatedNumber variant="display" weight="600" tone={over ? "danger" : "text"} value={hero} />
            {mode === "total" ? (
              <Text variant="title2" tone="textTertiary" numeric style={styles.target}>
                / {item.target.toLocaleString()}
              </Text>
            ) : null}
          </View>
          <View style={styles.labelRow}>
            <Text variant="subhead" tone="textSecondary">
              {label}
            </Text>
            {onPress ? (
              <RTLMirror>
                <ChevronRightIcon size={14} color={color("textTertiary")} />
              </RTLMirror>
            ) : null}
          </View>
        </View>
        <View style={styles.ring}>
          <CircularProgress
            progress={itemProgress}
            color={over ? color("danger") : item.color}
            trackColor={color("fill")}
            strokeWidth={6}
            size={88}
          />
          <View style={styles.iconTile}>
            <item.Icon size={20} strokeWidth={1.75} color={over ? color("danger") : color("textSecondary")} />
          </View>
        </View>
      </Surface>
  );

  if (!onPress) return card;
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={a11ySummary}
    >
      {card}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.lg,
  },
  text: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
  },
  valueRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: space.xs,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  target: {
    fontWeight: "500",
  },
  ring: {
    width: 88,
    height: 88,
    alignItems: "center",
    justifyContent: "center",
  },
  iconTile: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
});
