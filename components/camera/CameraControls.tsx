import { StyleSheet, View } from "react-native";
import getColor from "@/lib/ui/getColor";
import {
  FlashlightIcon,
  FlashlightOffIcon,
  ImageIcon,
  ScaleIcon,
} from "lucide-react-native";
import Button from "@/components/ui/Button";

type Props = {
  enableTorch: boolean;
  scaleActive: boolean;
  onToggleTorch: () => void;
  onToggleScale: () => void;
  onTakePhoto: () => void;
  onUpload: () => void;
  onToggleScaleScan?: () => void;
  isScanningScale?: boolean;
  scaleDisabled?: boolean;
};

export default function CameraControls({
  enableTorch,
  scaleActive,
  onToggleTorch,
  onToggleScale,
  onTakePhoto,
  onUpload,
  onToggleScaleScan,
  isScanningScale = false,
  scaleDisabled = false,
}: Props) {
  const handleShutter = scaleActive && !scaleDisabled ? onToggleScaleScan : onTakePhoto;

  return (
    <View style={styles.controlsContainer}>
      <View style={styles.sideGroup}>
        <Button
          variant="base"
          size="base"
          style={styles.controlButton}
          onPress={onUpload}
        >
          <ImageIcon color={getColor("white")} />
        </Button>
      </View>

      <View style={styles.shutterOuter}>
        <Button
          variant="base"
          size="base"
          style={[
            styles.shutterInner,
            scaleActive && isScanningScale && styles.shutterScanning,
            scaleActive && scaleDisabled && styles.shutterDisabled,
          ]}
          onPress={handleShutter}
        />
      </View>

      <View style={styles.sideGroup}>
        <Button
          variant="base"
          size="base"
          style={[
            styles.controlButton,
            scaleActive && styles.controlButtonActive,
          ]}
          onPress={onToggleScale}
        >
          <ScaleIcon color={getColor("white")} />
        </Button>

        <Button
          variant="base"
          size="base"
          style={[
            styles.controlButton,
            enableTorch && styles.controlButtonActive,
          ]}
          onPress={onToggleTorch}
        >
          {enableTorch ? (
            <FlashlightOffIcon color={getColor("white")} />
          ) : (
            <FlashlightIcon color={getColor("white")} />
          )}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controlsContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
  },
  sideGroup: {
    flexDirection: "row",
    gap: 12,
    minWidth: 56,
  },
  controlButton: {
    height: 48,
    width: 48,
    backgroundColor: getColor("black", 0.4),
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
  },
  controlButtonActive: {
    backgroundColor: getColor("white", 0.3),
  },
  shutterOuter: {
    height: 72,
    width: 72,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: getColor("white"),
    backgroundColor: getColor("black", 0.2),
    padding: 4,
  },
  shutterInner: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: getColor("white"),
  },
  shutterScanning: {
    backgroundColor: getColor("success"),
  },
  shutterDisabled: {
    backgroundColor: getColor("white", 0.4),
  },
});
