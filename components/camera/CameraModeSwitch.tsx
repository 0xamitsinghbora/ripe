import { StyleSheet, View } from "react-native";

import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";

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
 * its nutrition table. Uses a dark translucent pill so text stays crisp over live video.
 */
export default function CameraModeSwitch({ mode, onChange }: Props) {
  const trackBg = getColor("bg", 0.84, "dark");
  const trackBorder = getColor("white", 0.16, "dark");
  const activeBg = getColor("text", undefined, "dark");
  const activeFg = getColor("bg", undefined, "dark");
  const inactiveFg = getColor("text", 0.78, "dark");

  return (
    <View
      style={[styles.track, { backgroundColor: trackBg, borderColor: trackBorder }]}
      accessibilityRole="tablist"
    >
      {MODES.map((option) => {
        const selected = option.mode === mode;
        return (
          <PressableScale
            key={option.mode}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.option, selected ? { backgroundColor: activeBg } : null]}
            onPress={() => {
              if (selected) return;
              haptic.light();
              onChange(option.mode);
            }}
          >
            <Text variant="subhead" weight="600" color={selected ? activeFg : inactiveFg}>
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
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.xs,
    gap: space.xs,
    ...continuousCurve,
  },
  option: {
    minHeight: space["2xl"] + space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
});
