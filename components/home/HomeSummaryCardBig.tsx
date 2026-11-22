import { ComponentType, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { LucideProps } from "lucide-react-native";
import {
  SharedValue,
  useDerivedValue,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import CircularProgress from "../ui/CircularProgress";
import PressableScale from "../ui/PressableScale";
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
};

/** Cal AI hero card: huge number on the left, ring with icon on the right. */
export default function HomeSummaryCardBig({ item, progress, mode = "total", onPress }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const ratio = calcRatio(item.value, item.target);
  const animatedRatio = useSharedValue(ratio);

  useEffect(() => {
    animatedRatio.value = withSpring(ratio, spring.smooth);
  }, [ratio, animatedRatio]);

  const itemProgress = useDerivedValue(() => animatedRatio.value * progress.value);

  const remaining = Math.round(item.target - item.value);
  const over = remaining < 0;
  const hero = mode === "left" ? Math.abs(remaining) : Math.round(item.value);
  const label =
    mode === "left" ? t(over ? "nutrition.over" : "nutrition.left", { name: item.name }) : item.name;

  const card = (
      <Surface style={styles.card}>
        <View style={styles.text}>
          <View style={styles.valueRow}>
            <AnimatedNumber variant="display" tone={over ? "danger" : "text"} value={hero} />
            {mode === "total" ? (
              <Text variant="title2" tone="textTertiary" numeric style={styles.target}>
                / {item.target.toLocaleString()}
              </Text>
            ) : null}
          </View>
          <Text variant="subhead" tone="textSecondary">
            {label}
          </Text>
        </View>
        <View style={styles.ring}>
          <CircularProgress
            progress={itemProgress}
            color={over ? color("danger") : item.color}
            trackColor={color("fill")}
            strokeWidth={9}
            size={104}
          />
          <View style={[styles.iconTile, { backgroundColor: color("fill") }]}>
            <item.Icon size={22} strokeWidth={2} color={color("text")} />
          </View>
        </View>
      </Surface>
  );

  if (!onPress) return card;
  return (
    <PressableScale onPress={onPress} scaleTo={0.98}>
      {card}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: space.xl,
  },
  text: {
    flexShrink: 1,
  },
  valueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
  target: {
    fontWeight: "500",
  },
  ring: {
    width: 104,
    height: 104,
    alignItems: "center",
    justifyContent: "center",
  },
  iconTile: {
    position: "absolute",
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
