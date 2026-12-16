import { StyleSheet, View } from "react-native";

import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

export type CameraMode = "food" | "label";

const MODES: { mode: CameraMode; label: string }[] = [
  { mode: "food", label: "Food" },
  { mode: "label", label: "Label" },
];

type Props = {
  mode: CameraMode;
  onChange: (mode: CameraMode) => void;
};

/**
 * What the shutter does: log a meal from a photo of food, or check a pack from
 * its nutrition table. Fixed white/black: it sits on the live camera feed.
 */
export default function CameraModeSwitch({ mode, onChange }: Props) {
  const { color } = useColors();

  return (
    <View style={[styles.track, { backgroundColor: color("black", 0.45) }]} accessibilityRole="tablist">
      {MODES.map((option) => {
        const selected = option.mode === mode;
        return (
          <PressableScale
            key={option.mode}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.option, selected ? { backgroundColor: color("white") } : null]}
            onPress={() => {
              if (selected) return;
              haptic.light();
              onChange(option.mode);
            }}
          >
            <Text variant="subhead" weight="600" color={selected ? color("black") : color("white")}>
              {option.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    alignSelf: "center",
    borderRadius: radius.full,
    padding: space.xs,
    gap: space.xs,
  },
  option: {
    minHeight: 36,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
