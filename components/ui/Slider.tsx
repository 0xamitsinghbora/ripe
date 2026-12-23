import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { minTouch, radius, shadowFor } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { clamp } from "@/shared/math";

type Props = {
  /** 0 to 1. */
  value: number;
  onChange: (value: number) => void;
  /** How far a screen reader's swipe moves it. */
  step?: number;
  accessibilityLabel: string;
  /** The value in words ("72 kg, around February"). */
  valueText: string;
};

const THUMB = 24;

/** A thin track with a thumb to drag, or tap anywhere on the line. */
export default function Slider({ value, onChange, step = 0.1, accessibilityLabel, valueText }: Props) {
  const { color, scheme } = useColors();
  const [width, setWidth] = useState(0);
  const room = Math.max(1, width - THUMB);
  const moveTo = (x: number) => {
    onChange(clamp((x - THUMB / 2) / room, 0, 1));
  };
  const pan = Gesture.Pan()
    .activeOffsetX([-4, 4])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      scheduleOnRN(moveTo, e.x);
    });
  const tap = Gesture.Tap().onEnd((e) => {
    scheduleOnRN(moveTo, e.x);
  });

  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)}>
      <View
        collapsable={false}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: valueText }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const by = nativeEvent.actionName === "increment" ? step : -step;
          onChange(clamp(value + by, 0, 1));
        }}
        onLayout={(e) => {
          setWidth(e.nativeEvent.layout.width);
        }}
        style={styles.slider}
      >
        <View style={[styles.track, { backgroundColor: color("goalLine") }]}>
          <View style={[styles.fill, { width: THUMB / 2 + value * room, backgroundColor: color("text") }]} />
        </View>
        <View
          style={[
            styles.thumb,
            { backgroundColor: color("white"), boxShadow: shadowFor("float", scheme), start: value * room },
          ]}
        />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  slider: { height: minTouch, justifyContent: "center" },
  track: { height: 4, borderRadius: radius.full, overflow: "hidden" },
  fill: { height: "100%" },
  thumb: { position: "absolute", width: THUMB, height: THUMB, borderRadius: radius.full },
});
