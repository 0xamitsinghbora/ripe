import { StyleSheet, View, type DimensionValue } from "react-native";

import getColor from "@/lib/ui/getColor";
import Text from "@/components/ui/Text";
import { SCALE_ROI } from "@/lib/scale/roi";
import { UNIT_LABEL } from "@/lib/scale/units";
import type { StabilizerState } from "@/lib/scale/stabilizer";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import { radius } from "@/lib/ui/tokens";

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
  const getColor = useLegacyColor();
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  const { reading, streak, required, isStable } = state;

  const status = (() => {
    if (!isReady) {
      const percent = Math.round(downloadProgress * 100);
      return downloadProgress > 0 && downloadProgress < 1
        ? t("scaleReader.preparingPct", { percent })
        : t("scaleReader.preparing");
    }
    if (isStable && reading) {
      return t("scaleReader.locked", { value: `${reading.value.toString()} ${UNIT_LABEL[reading.unit]}` });
    }
    if (!isScanning) {
      return t("scaleReader.lineUp");
    }
    if (reading) {
      return t("scaleReader.holding", { value: `${reading.value.toString()} ${UNIT_LABEL[reading.unit]}`, streak, required });
    }
    return t("scaleReader.looking");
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
        <Text variant="subhead" color={getColor("white")} style={styles.statusText}>
          {status}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
  },
  target: {
    position: "absolute",
    borderWidth: 2,
    borderColor: getColor("white"),
    borderRadius: radius.md,
    backgroundColor: "transparent",
    boxShadow: [
      {
        offsetX: 0,
        offsetY: 0,
        color: getColor("black", 0.5),
        spreadDistance: 999,
      },
    ],
  },
  targetLocked: {
    borderColor: getColor("success"),
  },
  statusContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  statusText: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: getColor("black", 0.55),
    textAlign: "center",
  },
});
