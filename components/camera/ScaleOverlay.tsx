import { useMemo } from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";

import Text from "@/components/ui/Text";
import { SCALE_ROI } from "@/lib/scale/roi";
import { UNIT_LABEL } from "@/lib/scale/units";
import type { StabilizerState } from "@/lib/scale/stabilizer";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";

type Props = {
  /** Both OCR models loaded and ready. */
  isReady: boolean;
  /** Model download progress on first launch, 0 to 1. */
  downloadProgress: number;
  /** Whether the capture loop is running. */
  isScanning: boolean;
  /** Current agreement state from the stabilizer. */
  state: StabilizerState;
};

/** Converts a 0–1 fraction into a percentage dimension. */
function percent(fraction: number): DimensionValue {
  return `${(fraction * 100).toFixed(4)}%` as DimensionValue;
}

/**
 * Framing box and status readout for the scale-reading mode.
 *
 * The box position comes from the same `SCALE_ROI` constant the crop uses, so
 * what the user lines up is exactly what gets recognized.
 */
export default function ScaleOverlay({
  isReady,
  downloadProgress,
  isScanning,
  state,
}: Props) {
  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  const { reading, streak, required, isStable } = state;

  const status = (() => {
    if (!isReady) {
      const percent = Math.round(downloadProgress * 100);
      return downloadProgress > 0 && downloadProgress < 1
        ? `Preparing reader… ${percent}%`
        : "Preparing reader…";
    }
    if (isStable && reading) {
      return `Locked: ${reading.value.toString()} ${UNIT_LABEL[reading.unit]}`;
    }
    if (!isScanning) {
      return "Line up the display, then tap to read";
    }
    if (reading) {
      return `${reading.value.toString()} ${UNIT_LABEL[reading.unit]} — holding ${streak}/${required}`;
    }
    return "Looking for digits…";
  })();

  return (
    <View style={styles.container} pointerEvents="none">
      <View
        style={[
          styles.target,
          {
            left: percent(SCALE_ROI.x),
            top: percent(SCALE_ROI.y),
            width: percent(SCALE_ROI.width),
            height: percent(SCALE_ROI.height),
          },
          isStable && styles.targetLocked,
        ]}
      />

      <View
        style={[
          styles.statusContainer,
          { top: percent(SCALE_ROI.y + SCALE_ROI.height + 0.03) },
        ]}
      >
        <Text variant="subhead" color={color("white")} style={styles.statusText}>
          {status}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (color: ReturnType<typeof useColors>["color"]) =>
  StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
  },
  target: {
    position: "absolute",
    borderWidth: 2,
    borderColor: color("white"),
    borderRadius: radius.md,
    backgroundColor: "transparent",
    boxShadow: [
      {
        offsetX: 0,
        offsetY: 0,
        color: color("black", 0.5),
        spreadDistance: 999,
      },
    ],
  },
  targetLocked: {
    borderColor: color("success"),
  },
  statusContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  statusText: {
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: color("black", 0.55),
    textAlign: "center",
  },
});
