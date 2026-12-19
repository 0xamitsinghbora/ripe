import { StyleSheet, View } from "react-native";
import { ImageIcon, ZapIcon, ZapOffIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import getColor from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";

type Props = {
  enableTorch: boolean;
  onToggleTorch: () => void;
  onTakePhoto: () => void;
  onUpload: () => void;
};

/**
 * Minimal camera controls: gallery upload, shutter capture, and flash toggle.
 * Dark translucent overlays guarantee crisp contrast over live camera previews.
 */
export default function CameraControls({
  enableTorch,
  onToggleTorch,
  onTakePhoto,
  onUpload,
}: Props) {
  const foreground = getColor("text", undefined, "dark");
  const surfaceBg = getColor("surface", 0.82, "dark");
  const surfaceBorder = getColor("white", 0.18, "dark");
  const torchActiveBg = getColor("diet", undefined, "dark");
  const torchActiveFg = getColor("bg", undefined, "dark");

  const onShutter = () => {
    haptic.medium();
    onTakePhoto();
  };

  return (
    <View style={styles.shutterRow}>
      <PressableScale
        onPress={onUpload}
        accessibilityRole="button"
        accessibilityLabel="Gallery"
        style={[
          styles.round,
          { backgroundColor: surfaceBg, borderColor: surfaceBorder },
        ]}
      >
        <ImageIcon size={22} color={foreground} />
      </PressableScale>

      <PressableScale
        onPress={onShutter}
        scaleTo={0.9}
        accessibilityRole="button"
        accessibilityLabel="Take photo"
        style={[
          styles.shutterOuter,
          {
            borderColor: foreground,
            backgroundColor: getColor("bg", 0.35, "dark"),
          },
        ]}
      >
        <View style={[styles.shutterInner, { backgroundColor: foreground }]} />
      </PressableScale>

      <PressableScale
        onPress={onToggleTorch}
        accessibilityRole="button"
        accessibilityLabel={enableTorch ? "Turn flash off" : "Turn flash on"}
        style={[
          styles.round,
          enableTorch
            ? { backgroundColor: torchActiveBg, borderColor: torchActiveBg }
            : { backgroundColor: surfaceBg, borderColor: surfaceBorder },
        ]}
      >
        {enableTorch ? (
          <ZapIcon size={20} color={torchActiveFg} fill={torchActiveFg} />
        ) : (
          <ZapOffIcon size={20} color={foreground} />
        )}
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  shutterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space["2xl"],
  },
  round: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: radius.full,
    borderWidth: space.xs,
    padding: space.xs,
  },
  shutterInner: {
    flex: 1,
    borderRadius: radius.full,
  },
});
