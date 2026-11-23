import React from "react";
import { StyleSheet, View, ScrollView } from "react-native";
import {
  type BarbellSpec,
  type LoadedPlate,
  type WeightUnit,
  formatPlateSummary,
} from "@/lib/workout/equipment";
import getColor from "@/lib/workout/getColor";
import Text from "../ui/Text";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { useTranslation } from "@/lib/i18n";

type PlateVisualizerProps = {
  barbell: BarbellSpec;
  platesPerSide: LoadedPlate[];
  targetWeight: number;
  totalLoadedWeight: number;
  remainder: number;
  unit: WeightUnit;
};

export default function PlateVisualizer({
  barbell,
  platesPerSide,
  targetWeight,
  totalLoadedWeight,
  remainder,
  unit,
}: PlateVisualizerProps) {
  const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  // Expand each loaded plate group into individual plates for visual rendering
  const individualPlates: { weight: number; color: string; textColor: string; width: number; height: number }[] = [];
  platesPerSide.forEach((p) => {
    for (let i = 0; i < p.count; i++) {
      individualPlates.push({
        weight: p.weight,
        color: p.spec.color,
        textColor: p.spec.textColor,
        width: Math.max(10, p.spec.widthPx),
        height: Math.max(34, Math.round(p.spec.heightRatio * 100)),
      });
    }
  });

  const hasPlates = individualPlates.length > 0;

  return (
    <View style={styles.container}>
      {/* Sleeve & Plate graphic */}
      <View style={styles.canvasContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.canvasScroll}
        >
          {/* Barbell shaft leading up to collar */}
          <View style={styles.shaft} />

          {/* Barbell collar stopper (ring where plates stop) */}
          <View style={styles.collarStopper}>
            <View style={styles.collarHighlight} />
          </View>

          {/* Barbell sleeve underlying bar */}
          <View style={styles.sleeveRow}>
            {/* Horizontal sleeve bar inside */}
            <View style={styles.sleeveBar} />

            {/* Individual Olympic plates loaded against collar */}
            {individualPlates.map((plate, idx) => (
              <View
                key={`plate-${plate.weight}-${idx}`}
                style={[
                  styles.plate,
                  {
                    backgroundColor: plate.color,
                    width: plate.width,
                    height: plate.height,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.plateText,
                    {
                      color: plate.textColor,
                      fontSize: plate.height < 45 ? 8 : 10,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {plate.weight}
                </Text>
              </View>
            ))}

            {/* Barbell spring collar / clamp at the outer edge */}
            {hasPlates && (
              <View style={styles.clamp}>
                <View style={styles.clampHandle} />
              </View>
            )}

            {/* Exposed sleeve tip */}
            <View style={styles.sleeveTip} />
          </View>
        </ScrollView>
      </View>

      {/* Loading summary breakdown */}
      <View style={styles.summaryContainer}>
        <View style={styles.summaryHeader}>
          <Text style={styles.summaryTitle}>
            {t("plate.eachSide", { value: hasPlates ? formatPlateSummary(platesPerSide, unit) : t("plate.emptyBar") })}
          </Text>
          <Text style={styles.barWeightText}>
            {t("plate.barWeight", { weight: barbell.weight, unit })}
          </Text>
        </View>

        {/* Plate chips */}
        {hasPlates && (
          <View style={styles.chipsRow}>
            {platesPerSide.map((p) => (
              <View key={`chip-${p.weight}`} style={styles.chip}>
                <View
                  style={[
                    styles.chipDot,
                    { backgroundColor: p.spec.color },
                  ]}
                />
                <Text style={styles.chipText}>
                  {p.count} × {p.weight} {unit}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Remainder notice if exact match is impossible with standard denominations */}
        {remainder > 0 && (
          <View style={styles.remainderContainer}>
            <Text style={styles.remainderText}>
              {t("plate.remainder", { weight: totalLoadedWeight, unit, remainder })}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    borderRadius: 16,
    backgroundColor: getColor("card"),
    borderWidth: 1,
    borderColor: getColor("border"),
    padding: 16,
    marginVertical: 12,
  },
  canvasContainer: {
    height: 120,
    backgroundColor: getColor("background"),
    borderRadius: 12,
    justifyContent: "center",
    overflow: "hidden",
  },
  canvasScroll: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    minWidth: "100%",
  },
  shaft: {
    width: 28,
    height: 16,
    backgroundColor: "#94A3B8",
    borderTopLeftRadius: 3,
    borderBottomLeftRadius: 3,
  },
  collarStopper: {
    width: 14,
    height: 64,
    backgroundColor: "#334155",
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#475569",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 2,
  },
  collarHighlight: {
    width: 3,
    height: 52,
    backgroundColor: "#64748B",
    borderRadius: 1,
  },
  sleeveRow: {
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
  },
  sleeveBar: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 22,
    backgroundColor: "#64748B",
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  plate: {
    borderRadius: 3,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.25)",
    justifyContent: "center",
    alignItems: "center",
    marginHorizontal: 1,
    zIndex: 3,
    shadowColor: "#000",
    shadowOffset: { width: 1, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 1,
    elevation: 2,
  },
  plateText: {
    fontWeight: "700",
    textAlign: "center",
  },
  clamp: {
    width: 9,
    height: 38,
    backgroundColor: "#E2E8F0",
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "#94A3B8",
    marginLeft: 2,
    zIndex: 3,
    justifyContent: "flex-start",
    alignItems: "center",
  },
  clampHandle: {
    width: 14,
    height: 6,
    backgroundColor: "#475569",
    borderRadius: 2,
    position: "absolute",
    top: -4,
  },
  sleeveTip: {
    width: 30,
    height: 22,
    backgroundColor: "#64748B",
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  summaryContainer: {
    marginTop: 14,
    gap: 8,
  },
  summaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: getColor("foreground"),
    flex: 1,
  },
  barWeightText: {
    fontSize: 12,
    fontWeight: "500",
    color: getColor("mutedForeground"),
    marginLeft: 8,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: getColor("muted"),
    gap: 6,
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
    color: getColor("foreground"),
  },
  remainderContainer: {
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: getColor("muted"),
  },
  remainderText: {
    fontSize: 11,
    color: getColor("mutedForeground"),
  },
});
