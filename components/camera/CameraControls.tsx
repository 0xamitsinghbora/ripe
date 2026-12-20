import { ImageIcon, KeyboardIcon, ZapIcon, ZapOffIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";

type Props = {
  enableTorch: boolean;
  onToggleTorch: () => void;
  onUpload: () => void;
  /** Left out when there's nothing to press: a barcode scans by itself. */
  onTakePhoto?: () => void;
  /** Takes the shutter's place: the digits, for a code that won't scan. */
  onTypeNumber?: () => void;
};

/** Gallery, shutter and light, on the camera's dark bar. */
export default function CameraControls({ enableTorch, onToggleTorch, onTakePhoto, onTypeNumber, onUpload }: Props) {
  const white = getColor("white", undefined, "dark");

  const side = (Glyph: LucideIcon, label: string, a11y: string, onPress: () => void, active = false) => (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={styles.side}>
      <View style={[styles.round, { backgroundColor: active ? white : getColor("fill", undefined, "dark") }]}>
        <Glyph size={20} color={active ? getColor("black", undefined, "dark") : white} />
      </View>
      <Text variant="caption" weight="600" color={white}>
        {label}
      </Text>
    </PressableScale>
  );

  return (
    <View style={styles.row}>
      {side(ImageIcon, "Gallery", "Gallery", onUpload)}
      {onTakePhoto ? (
        <PressableScale
          onPress={() => {
            haptic.medium();
            onTakePhoto();
          }}
          scaleTo={0.92}
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          style={[styles.shutter, { borderColor: white }]}
        >
          <View style={[styles.disc, { backgroundColor: white }]} />
        </PressableScale>
      ) : onTypeNumber ? (
        side(KeyboardIcon, "Type it", "Type the barcode number", onTypeNumber)
      ) : null}
      {side(
        enableTorch ? ZapIcon : ZapOffIcon,
        "Light",
        enableTorch ? "Turn the light off" : "Turn the light on",
        onToggleTorch,
        enableTorch,
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 76, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 30 },
  side: { width: 60, alignItems: "center", gap: 6 },
  round: { width: 44, height: 44, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  shutter: { width: 76, height: 76, borderRadius: radius.full, borderWidth: space.xs, alignItems: "center", justifyContent: "center" },
  disc: { width: 60, height: 60, borderRadius: radius.full },
});
