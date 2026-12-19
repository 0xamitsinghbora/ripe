import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";

export const CAMERA_MODES = ["food", "barcode", "label", "menu"] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];

const LABELS: Record<CameraMode, string> = { food: "Food", barcode: "Barcode", label: "Label", menu: "Menu" };

type Props = {
  mode: CameraMode;
  onChange: (mode: CameraMode) => void;
};

/** One camera for every scan: what it looks for. Always light on dark, over the video. */
export default function CameraModeSwitch({ mode, onChange }: Props) {
  const white = getColor("white", undefined, "dark");
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {CAMERA_MODES.map((option) => {
        const selected = option === mode;
        return (
          <PressableScale
            key={option}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.option, selected ? { backgroundColor: getColor("white", 0.2, "dark") } : null]}
            onPress={() => {
              if (selected) return;
              haptic.light();
              onChange(option);
            }}
          >
            <Text variant="caption" weight="700" color={white}>
              {LABELS[option]}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignSelf: "center", gap: space.xs },
  option: {
    minHeight: 36,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
