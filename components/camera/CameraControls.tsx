import { StyleSheet, View } from "react-native";
import { ImageIcon, ZapIcon, ZapOffIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  enableTorch: boolean;
  onToggleTorch: () => void;
  onTakePhoto: () => void;
  onUpload: () => void;
};

/**
 * Minimal camera controls: gallery upload, shutter capture, and flash toggle.
 * Colors are fixed white/black — they sit on the live camera feed.
 */
export default function CameraControls({
  enableTorch,
  onToggleTorch,
  onTakePhoto,
  onUpload,
}: Props) {
  const { color } = useColors();
  const white = color("white");
  const black = color("black");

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
        style={[styles.round, { backgroundColor: color("black", 0.45) }]}
      >
        <ImageIcon size={22} color={white} />
      </PressableScale>

      <PressableScale
        onPress={onShutter}
        scaleTo={0.9}
        accessibilityRole="button"
        accessibilityLabel="Take photo"
        style={[styles.shutterOuter, { borderColor: white }]}
      >
        <View style={[styles.shutterInner, { backgroundColor: white }]} />
      </PressableScale>

      <PressableScale
        onPress={onToggleTorch}
        accessibilityRole="button"
        accessibilityLabel={enableTorch ? "Turn flash off" : "Turn flash on"}
        style={[styles.round, { backgroundColor: enableTorch ? white : color("black", 0.45) }]}
      >
        {enableTorch ? <ZapIcon size={20} color={black} fill={black} /> : <ZapOffIcon size={20} color={white} />}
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
    padding: space.xs,
  },
  shutterInner: {
    flex: 1,
    borderRadius: radius.full,
  },
});
