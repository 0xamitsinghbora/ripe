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
  /**
   * Share over the target that still counts as on target, shown in the normal
   * color (a plan within its tolerance isn't "over"). Default 0.
   */
  overSlack?: number;
  onPress?: () => void;
};

/** Cal AI macro tile: number + label on top, colored ring with icon below. */
export default function HomeSummaryCard({ item, progress, mode = "total", overSlack = 0, onPress }: Props) {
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
  const over = item.value > item.target * (1 + overSlack) && remaining < 0;
  const hero = mode === "left" ? Math.abs(remaining) : Math.round(item.value);
  const label =
    mode === "left" ? t(over ? "nutrition.over" : "nutrition.left", { name: item.name }) : item.name;
  const a11ySummary =
    mode === "total"
      ? `${hero.toLocaleString()}${unit} / ${item.target.toLocaleString()}${unit} ${label}`
      : `${hero.toLocaleString()}${unit} ${label}`;

  const card = (
    <Surface
      padding="md"
      style={styles.card}
      accessible={!onPress}
      accessibilityRole={onPress ? undefined : "summary"}
      accessibilityLabel={onPress ? undefined : a11ySummary}
    >
      <View>
        <View style={styles.valueRow}>
          <AnimatedNumber
            variant="headline"
            tone={over ? "danger" : "text"}
            value={hero}
            suffix={mode === "left" ? unit : undefined}
          />
          {mode === "total" ? (
            <Text variant="caption" tone="textTertiary" numeric style={styles.target}>
              {" "}
              / {item.target.toLocaleString()}
              {unit}
            </Text>
          ) : null}
        </View>
        <View style={styles.labelRow}>
          <Text
            variant="caption"
            tone="textSecondary"
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={styles.label}
          >
            {label}
          </Text>
          {onPress ? (
            <RTLMirror>
              <ChevronRightIcon size={12} color={color("textTertiary")} style={styles.chevron} />
            </RTLMirror>
          ) : null}
        </View>
      </View>
      <View style={styles.ring}>
        <CircularProgress
          progress={itemProgress}
          color={over ? color("danger") : item.color}
          trackColor={color("fill")}
          strokeWidth={4.5}
          size={60}
        />
        <View style={styles.iconTile}>
          <item.Icon size={15} strokeWidth={1.75} color={color("textSecondary")} />
        </View>
      </View>
    </Surface>
  );

  if (!onPress) return card;
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      style={styles.pressable}
      accessibilityRole="button"
      accessibilityLabel={a11ySummary}
    >
      {card}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // Two caption lines reserved so long translations ("Carbohidratos restantes")
  // wrap instead of truncating, and all three cards keep the same height.
  label: {
    flexShrink: 1,
    minHeight: typeScale.caption.lineHeight * 2,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 2,
  },
  chevron: {
    marginTop: 2,
  },
  pressable: {
    flex: 1,
  },
  card: {
    flex: 1,
    gap: space.md,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  valueRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
  },
  target: {
    flexShrink: 1,
  },
  ring: {
    width: 60,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  iconTile: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
});
