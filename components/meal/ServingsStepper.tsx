import { MinusIcon, PlusIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "../ui/PressableScale";
import Text from "../ui/Text";
import { MAX_SERVINGS, MIN_SERVINGS } from "@/lib/db/repositories/mealRepository";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Props = {
  value: number;
  onChange: (servings: number) => void;
  disabled?: boolean;
};

const STEP = 0.5;
const format = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** Cal AI-style "Servings  − 1 +" pill. Half-serving steps. */
export default function ServingsStepper({ value, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();

  const step = (dir: 1 | -1) => {
    const next = Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, value + dir * STEP));
    if (next === value) return;
    haptic.selection();
    onChange(next);
  };

  const noLess = disabled === true || value <= MIN_SERVINGS;
  const noMore = disabled === true || value >= MAX_SERVINGS;

  return (
    <View style={styles.row}>
      <Text variant="subhead" tone="textSecondary">
        {t("meal.servings")}
      </Text>
      <View
        style={[styles.pill, { borderColor: color("border") }]}
        accessibilityRole="adjustable"
        accessibilityLabel={t("meal.servings")}
        accessibilityValue={{ text: format(value) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          step(e.nativeEvent.actionName === "increment" ? 1 : -1);
        }}
      >
        <PressableScale
          hitSlop={8}
          disabled={noLess}
          onPress={() => {
            step(-1);
          }}
          accessibilityLabel={t("meal.fewerServings")}
          style={[styles.btn, noLess && styles.dim]}
        >
          <MinusIcon size={16} color={color("text")} />
        </PressableScale>
        <Text variant="headline" numeric style={styles.value}>
          {format(value)}
        </Text>
        <PressableScale
          hitSlop={8}
          disabled={noMore}
          onPress={() => {
            step(1);
          }}
          accessibilityLabel={t("meal.moreServings")}
          style={[styles.btn, noMore && styles.dim]}
        >
          <PlusIcon size={16} color={color("text")} />
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.full,
    paddingHorizontal: space.xs,
  },
  btn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  dim: {
    opacity: 0.35,
  },
  value: {
    minWidth: 32,
    textAlign: "center",
  },
});
