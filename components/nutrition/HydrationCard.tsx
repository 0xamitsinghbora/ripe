import React, { useState, useEffect } from "react";
import { I18nManager, StyleSheet, View, Pressable } from "react-native";
import { DropletIcon, RotateCcwIcon, PlusIcon } from "lucide-react-native";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import SafeArea from "../ui/SafeArea";
import { Toast } from "../ui/Toast";
import getColor from "@/lib/ui/getColor";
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
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

export default function HydrationCard() {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const system: MeasurementSystem = isImperial ? "imperial" : "metric";

  const defaultTarget = getHydrationTarget(
    profile.data?.weight,
    profile.data?.sex,
    profile.data?.country
  );

  const [hydration, setHydration] = useState<DailyHydrationLog>(() => {
    const log = getDailyHydration();
    if (!log.targetMl || log.targetMl === 2500) {
      log.targetMl = defaultTarget;
    }
    return log;
  });

  useEffect(() => {
    const log = getDailyHydration();
    if (!log.targetMl || log.targetMl === 2500) {
      log.targetMl = defaultTarget;
    }
    setHydration(log);
  }, [profile.data?.weight, profile.data?.sex, profile.data?.country, defaultTarget]);

  const presets = getHydrationPresets(system);

  const targetMl = hydration.targetMl || defaultTarget;
  const progressRatio = Math.min(1.0, hydration.totalMl / targetMl);
  const progressPercent = Math.min(100, Math.round((hydration.totalMl / targetMl) * 100));

  const handleAddPreset = (amountMl: number, label: string) => {
    const updated = logHydration(amountMl);
    setHydration(updated);
    Toast.show({
      text: t("home.waterLogged", { amount: label }),
      variant: "success",
    });
  };

  const handleUndo = () => {
    if (hydration.entries.length === 0) return;
    const lastEntry = hydration.entries[0];
    const updated = removeHydrationLog(lastEntry.id);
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
            <View style={styles.iconCircle}>
              <DropletIcon size={16} color={getColor("cyan")} />
            </View>
            <View>
              <Text size="12" color={getColor("mutedForeground")} weight="600">
                DAILY HYDRATION
              </Text>
              <Text size="16" weight="700">
                {formattedCurrent} / {formattedTarget}
              </Text>
            </View>
          </View>

          {hydration.entries.length > 0 && (
            <Pressable
              onPress={handleUndo}
              style={styles.undoButton}
              accessibilityLabel={t("home.undoWater")}
            >
              <RotateCcwIcon size={14} color={getColor("mutedForeground")} />
            </Pressable>
          )}
        </View>

        {/* Progress Bar */}
        <View style={styles.progressContainer}>
          <View
            style={[
              styles.progressBarBackground,
              { flexDirection: I18nManager.isRTL ? "row-reverse" : "row" },
            ]}
          >
            <View
              style={[
                styles.progressBarFill,
                { width: `${progressRatio * 100}%` },
              ]}
            />
          </View>
          <Text size="12" color={getColor("cyan")} weight="600" style={styles.percentText}>
            {progressPercent}%
          </Text>
        </View>

        {/* Quick Log Presets */}
        <View style={styles.presetsRow}>
          {presets.slice(0, 4).map((p) => (
            <Pressable
              key={p.id}
              onPress={() => { handleAddPreset(p.amountMl, p.shortLabel); }}
              style={styles.presetButton}
            >
              <PlusIcon size={12} color={getColor("cyan")} />
              <Text size="12" weight="600" color={getColor("foreground")}>
                {p.shortLabel}
              </Text>
            </Pressable>
          ))}
        </View>
      </Surface>
    </SafeArea>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  safeArea: {
    marginVertical: 6,
  },
  card: {
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: getColor("cyan", 0.15),
    justifyContent: "center",
    alignItems: "center",
  },
  undoButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: getColor("muted"),
  },
  progressContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  progressBarBackground: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: getColor("muted"),
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: 4,
    backgroundColor: getColor("cyan"),
  },
  percentText: {
    minWidth: 36,
    textAlign: "right",
  },
  presetsRow: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between",
  },
  presetButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: getColor("muted"),
    gap: 4,
  },
});
