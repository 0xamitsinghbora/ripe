import { RotateCcwIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import {
  type DailyHydrationLog,
  formatFluid,
  getHydrationPresets,
  hydrationLogKey,
  logHydration,
  removeHydrationLog,
} from "@/lib/nutrition/hydration";
import { useStoredJson } from "@/lib/storage/mmkv";
import useMeasurementSystem from "@/lib/units/useMeasurementSystem";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/**
 * Water on the + screen: today's total, the four glass sizes, and undo for
 * the last one. Home only shows the total.
 */
export default function WaterQuickLog() {
  const { color } = useColors();
  const system = useMeasurementSystem();
  const presets = getHydrationPresets(system).slice(0, 4);

  const [log] = useStoredJson<DailyHydrationLog | null>(hydrationLogKey(), null);
  const totalMl = log?.totalMl ?? 0;
  const last = log?.entries.at(0);

  return (
    <View style={styles.group}>
      <View style={styles.header}>
        <Text variant="overline" tone="textSecondary" style={styles.title}>
          Water
        </Text>
        <Text variant="subhead" tone="textSecondary" numeric>
          {`${formatFluid(totalMl, system === "imperial" ? "imperial" : "metric")} today`}
        </Text>
        {last ? (
          <PressableScale
            feedback="light"
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Undo last entry"
            onPress={() => {
              removeHydrationLog(last.id);
            }}
            style={styles.undo}
          >
            <RotateCcwIcon size={16} color={color("textSecondary")} />
          </PressableScale>
        ) : null}
      </View>
      <View style={styles.sizes}>
        {presets.map((p) => (
          <PressableScale
            key={p.id}
            feedback="none"
            scaleTo={0.95}
            accessibilityRole="button"
            accessibilityLabel={p.label}
            onPress={() => {
              haptic.selection();
              logHydration(p.amountMl);
            }}
            style={[styles.size, { backgroundColor: color("surface") }]}
          >
            <Text variant="subhead" weight="600" color={color("info")} numeric>
              {p.shortLabel}
            </Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: space.sm,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.xs,
    // The undo's height, so the row doesn't jump when it appears.
    height: 28,
  },
  title: {
    flex: 1,
  },
  undo: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  sizes: {
    flexDirection: "row",
    gap: space.sm,
  },
  size: {
    flex: 1,
    minHeight: minTouch + 8,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
});
