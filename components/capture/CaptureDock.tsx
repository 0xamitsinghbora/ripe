import { useState } from "react";
import { usePathname } from "expo-router";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { setCaptureDockHeight, useTabRowHeight } from "@/components/tabs/tabBarHeight";
import ActiveWorkoutMiniBar from "@/components/workout/session/ActiveWorkoutMiniBar";
import { gutter } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import CaptureBar from "./CaptureBar";

const FOOD_HINT = "e.g. 2 rotis and dal";
const TRAINING_HINT = "e.g. bench 3 × 8";

/**
 * Holds the capture bar above the tabs, over the whole screen so it can rise
 * with the keyboard and still be tapped. The workout in progress docks above it.
 */
export default function CaptureDock() {
  const { color } = useColors();
  const rowHeight = useTabRowHeight();
  const training = usePathname().endsWith("/workout");
  const [typing, setTyping] = useState(false);

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {typing ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close the keyboard"
          onPress={() => {
            Keyboard.dismiss();
          }}
          style={[StyleSheet.absoluteFill, { backgroundColor: color("bg", 0.6) }]}
        />
      ) : null}
      <KeyboardStickyView
        // The bar rests on the tabs; over the keyboard it doesn't need their room.
        offset={{ closed: 0, opened: rowHeight }}
        style={[styles.dock, { bottom: rowHeight }]}
      >
        <View
          pointerEvents="box-none"
          onLayout={(e) => {
            // Only the resting height: suggestions float over the screen instead of pushing it.
            if (!typing) setCaptureDockHeight(e.nativeEvent.layout.height);
          }}
        >
          {typing ? null : (
            <View style={styles.mini}>
              <ActiveWorkoutMiniBar />
            </View>
          )}
          <CaptureBar
            placeholder={training ? TRAINING_HINT : FOOD_HINT}
            training={training}
            focused={typing}
            onFocusChange={setTyping}
          />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { position: "absolute", start: 0, end: 0 },
  mini: { paddingHorizontal: gutter },
});
