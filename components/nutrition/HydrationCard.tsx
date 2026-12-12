import React, { useState, useEffect } from "react";
import { I18nManager, StyleSheet, View } from "react-native";
import { format } from "date-fns";
import { DropletIcon, RotateCcwIcon, PlusIcon } from "lucide-react-native";
import PressableScale from "../ui/PressableScale";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import SafeArea from "../ui/SafeArea";
import { Toast } from "../ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import {
  type MeasurementSystem,
  type DailyHydrationLog,
  getDailyHydration,
  getHydrationTarget,
  logHydration,
  removeHydrationLog,
  getHydrationPresets,
  formatFluid,
} from "@/lib/nutrition/hydration";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";
import { minTouch, radius, space } from "@/lib/ui/tokens";

export default function HydrationCard({ date }: { date?: Date }) {
  const { t } = useTranslation();
  const { color } = useColors();
  const profile = useProfile();
  const dateKey = date ? format(date, "yyyy-MM-dd") : undefined;
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const system: MeasurementSystem = isImperial ? "imperial" : "metric";

  const defaultTarget = getHydrationTarget(
    profile.data?.weight,
    profile.data?.sex,
    profile.data?.country
  );

  const [hydration, setHydration] = useState<DailyHydrationLog>(() => getDailyHydration(dateKey));

  useEffect(() => {
    setHydration(getDailyHydration(dateKey));
  }, [dateKey, profile.data?.weight, profile.data?.sex, profile.data?.country]);

  const presets = getHydrationPresets(system);

  // Always the profile's target (or the custom one). The log's own `targetMl`
  // is saved without the profile (2.5 L), so reading it made the target jump
  // from 2.6 L to 2.5 L on the first glass (ISS-033).
  const targetMl = defaultTarget;
  const progressRatio = Math.min(1.0, hydration.totalMl / targetMl);
  const progressPercent = Math.min(100, Math.round((hydration.totalMl / targetMl) * 100));

  const handleAddPreset = (amountMl: number, label: string) => {
    const updated = logHydration(amountMl, dateKey);
    setHydration(updated);
    Toast.show({
      text: t("home.waterLogged", { amount: label }),
      variant: "success",
    });
  };

  const handleUndo = () => {
    if (hydration.entries.length === 0) return;
    const lastEntry = hydration.entries[0];
    const updated = removeHydrationLog(lastEntry.id, dateKey);
    setHydration(updated);
    Toast.show({
      text: t("home.waterUndone"),
      variant: "default",
    });
  };

  const formattedCurrent = formatFluid(hydration.totalMl, system);
  const formattedTarget = formatFluid(targetMl, system);

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <Surface style={styles.card}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <DropletIcon size={18} strokeWidth={1.75} color={color("info")} />
            <View>
              <Text variant="subhead" tone="textSecondary">
                {t("planNutrition.water")}
              </Text>
              <Text variant="headline" numeric>
                {formattedCurrent} / {formattedTarget}
              </Text>
            </View>
          </View>

          {hydration.entries.length > 0 && (
            <PressableScale
              feedback="light"
              accessibilityRole="button"
              onPress={handleUndo}
              hitSlop={(minTouch - 32) / 2}
              style={[styles.undoButton, { backgroundColor: color("fill") }]}
              accessibilityLabel={t("home.undoWater")}
            >
              <RotateCcwIcon size={14} color={color("textSecondary")} />
            </PressableScale>
          )}
        </View>

        {/* Progress Bar */}
        <View style={styles.progressContainer}>
          <View
            style={[
              styles.progressBarBackground,
              {
                backgroundColor: color("fill"),
                flexDirection: I18nManager.isRTL ? "row-reverse" : "row",
              },
            ]}
          >
            <View
              style={[
                styles.progressBarFill,
                { width: `${progressRatio * 100}%`, backgroundColor: color("info") },
              ]}
            />
          </View>
          <Text variant="caption" tone="textSecondary" numeric style={styles.percentText}>
            {progressPercent}%
          </Text>
        </View>

        {/* Quick Log Presets */}
        <View style={styles.presetsRow}>
          {presets.slice(0, 4).map((p) => (
            <PressableScale
              key={p.id}
              feedback="selection"
              accessibilityRole="button"
              accessibilityLabel={p.shortLabel}
              onPress={() => { handleAddPreset(p.amountMl, p.shortLabel); }}
              style={[styles.presetButton, { backgroundColor: color("fill", 0.65) }]}
            >
              <PlusIcon size={12} color={color("textSecondary")} />
              <Text variant="caption" tone="text">
                {p.shortLabel}
              </Text>
            </PressableScale>
          ))}
        </View>
      </Surface>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    marginVertical: space.xs,
  },
  card: {
    padding: space.lg,
    gap: space.md,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  undoButton: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  progressContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  progressBarBackground: {
    flex: 1,
    height: 6,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: radius.sm,
  },
  percentText: {
    minWidth: 36,
    textAlign: "right",
  },
  presetsRow: {
    flexDirection: "row",
    gap: space.sm,
    justifyContent: "space-between",
  },
  presetButton: {
    flex: 1,
    minHeight: minTouch,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radius.sm,
    gap: space.xs,
  },
});
