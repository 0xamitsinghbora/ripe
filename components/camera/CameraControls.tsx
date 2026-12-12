import { StyleSheet, View } from "react-native";
import {
  BarcodeIcon,
  ImageIcon,
  ReceiptTextIcon,
  ScaleIcon,
  ScanLineIcon,
  ZapIcon,
  ZapOffIcon,
  type LucideIcon,
} from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

export type CameraMode = "food" | "barcode" | "label" | "scale";

type Props = {
  mode: CameraMode;
  onModeChange: (mode: CameraMode) => void;
  enableTorch: boolean;
  onToggleTorch: () => void;
  onTakePhoto: () => void;
  onUpload: () => void;
  onToggleScaleScan?: () => void;
  isScanningScale?: boolean;
  scaleDisabled?: boolean;
  /** Label mode: the on-device reader is still loading. */
  labelDisabled?: boolean;
};

type Chip = { key: CameraMode | "gallery"; icon: LucideIcon };

const CHIPS: Chip[] = [
  { key: "food", icon: ScanLineIcon },
  { key: "barcode", icon: BarcodeIcon },
  { key: "label", icon: ReceiptTextIcon },
  { key: "scale", icon: ScaleIcon },
  { key: "gallery", icon: ImageIcon },
];

/**
 * Camera controls: a row of mode tiles (the selected one is solid white,
 * the rest dark glass over the feed),
 * then flash · shutter. Colors are fixed white/black — they sit on the camera
 * feed, not on a themed surface.
 */
export default function CameraControls({
  mode,
  onModeChange,
  enableTorch,
  onToggleTorch,
  onTakePhoto,
  onUpload,
  onToggleScaleScan,
  isScanningScale = false,
  scaleDisabled = false,
  labelDisabled = false,
}: Props) {
  const { color } = useColors();
  const { t } = useTranslation();
  const white = color("white");
  const black = color("black");

  const onShutter = () => {
    haptic.medium();
    if (mode === "scale" && !scaleDisabled) onToggleScaleScan?.();
    else if (mode === "label" && labelDisabled) return;
    else onTakePhoto();
  };

  return (
    <View style={styles.container}>
      <View style={styles.chips}>
        {CHIPS.map((chip) => {
          const selected = chip.key === mode;
          return (
            <PressableScale
              key={chip.key}
              scaleTo={0.94}
              onPress={() => {
                if (chip.key === "gallery") {
                  onUpload();
                  return;
                }
                if (!selected) haptic.selection();
                onModeChange(chip.key);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[styles.chip, { backgroundColor: selected ? white : color("black", 0.45) }]}
            >
              <chip.icon size={20} strokeWidth={1.75} color={selected ? black : white} />
              <Text variant="caption" color={selected ? black : white} numberOfLines={1} style={selected ? styles.bold : null}>
                {t(`camera.${chip.key}`)}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      <View style={styles.shutterRow}>
        <PressableScale
          onPress={onToggleTorch}
          accessibilityLabel={t(enableTorch ? "camera.flashOff" : "camera.flashOn")}
          style={[styles.round, { backgroundColor: enableTorch ? white : color("black", 0.45) }]}
        >
          {enableTorch ? <ZapIcon size={20} color={black} fill={black} /> : <ZapOffIcon size={20} color={white} />}
        </PressableScale>

        {mode === "barcode" ? (
          // Barcodes are read continuously — no shutter needed.
          <View style={styles.shutterSpacer} />
        ) : (
          <PressableScale
            onPress={onShutter}
            scaleTo={0.9}
            accessibilityLabel={t("camera.takePhoto")}
            style={[styles.shutterOuter, { borderColor: white }]}
          >
            <View
              style={[
                styles.shutterInner,
                {
                  backgroundColor:
                    mode === "scale" && isScanningScale
                      ? color("success")
                      : (mode === "scale" && scaleDisabled) || (mode === "label" && labelDisabled)
                        ? color("white", 0.4)
                        : white,
                },
              ]}
            />
          </PressableScale>
        )}

        <View style={styles.round} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.xl,
    paddingHorizontal: space.lg,
  },
  chips: {
    flexDirection: "row",
    gap: space.sm,
  },
  chip: {
    flex: 1,
    height: 64,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
  },
  bold: {
    fontWeight: "700",
  },
  shutterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.sm,
  },
  round: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: radius.full,
    borderWidth: 4,
    padding: 4,
  },
  shutterInner: {
    flex: 1,
    borderRadius: radius.full,
  },
  shutterSpacer: {
    width: 76,
    height: 76,
  },
});
