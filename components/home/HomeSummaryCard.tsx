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
import Surface from "../ui/Surface";
import AnimatedNumber from "../ui/AnimatedNumber";
import Text from "../ui/Text";
import calcRatio from "@/lib/utils/calcRatio";
import { space, spring, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Props = {
  item: {
    name: string;
    value: number;
    target: number;
    Icon: ComponentType<LucideProps>;
    color: string;
    /** Unit appended to the number ("g", "mg"). */
    unit?: string;
  };
  progress: SharedValue<number>;
  /** `left`: "164g / Protein left". `total`: "28 / 30g / Fiber". */
  mode?: "left" | "total";
};

/** Cal AI macro tile: number + label on top, colored ring with icon below. */
export default function HomeSummaryCard({ item, progress, mode = "total" }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const ratio = calcRatio(item.value, item.target);
  const animatedRatio = useSharedValue(ratio);

  useEffect(() => {
    animatedRatio.value = withSpring(ratio, spring.smooth);
  }, [ratio, animatedRatio]);

  const itemProgress = useDerivedValue(() => animatedRatio.value * progress.value);

  const unit = item.unit ?? "";
  const remaining = Math.round(item.target - item.value);
  const over = remaining < 0;
  const hero = mode === "left" ? Math.abs(remaining) : Math.round(item.value);
  const label =
    mode === "left" ? t(over ? "nutrition.over" : "nutrition.left", { name: item.name }) : item.name;

  return (
    <Surface padding="md" style={styles.card}>
      <View>
        <View style={styles.valueRow}>
          <AnimatedNumber
            variant="headline"
            tone={over ? "danger" : "text"}
            value={hero}
            suffix={mode === "left" ? unit : undefined}
          />
          {mode === "total" ? (
            <Text variant="caption" tone="textTertiary" numeric>
              {" "}
              / {item.target.toLocaleString()}
              {unit}
            </Text>
          ) : null}
        </View>
        <Text variant="caption" tone="textSecondary" numberOfLines={2} style={styles.label}>
          {label}
        </Text>
      </View>
      <View style={styles.ring}>
        <CircularProgress
          progress={itemProgress}
          color={over ? color("danger") : item.color}
          trackColor={color("fill")}
          strokeWidth={6}
          size={72}
        />
        <View style={[styles.iconTile, { backgroundColor: color("fill") }]}>
          <item.Icon size={16} strokeWidth={2} color={item.color} />
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  // Two caption lines reserved so long translations ("Carbohidratos restantes")
  // wrap instead of truncating, and all three cards keep the same height.
  label: {
    minHeight: typeScale.caption.lineHeight * 2,
  },
  card: {
    flex: 1,
    gap: space.md,
    paddingTop: space.lg,
    paddingBottom: space.lg,
  },
  valueRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  ring: {
    width: 72,
    height: 72,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  iconTile: {
    position: "absolute",
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
