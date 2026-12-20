import { useState } from "react";
import { usePathname } from "expo-router";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { setCaptureDockHeight, useTabRowHeight } from "@/components/tabs/tabBarHeight";
import ActiveWorkoutMiniBar from "@/components/workout/session/ActiveWorkoutMiniBar";
import { useAllMeals, useProfile } from "@/lib/db/hooks";
import { isLateNight } from "@/lib/home/greeting";
import { slotAt } from "@/lib/meal/slotAt";
import { useVisitTime } from "@/lib/progress/useProgress";
import { gutter } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { dayRollover } from "@/shared/domain";
import CaptureBar from "./CaptureBar";

const FOOD_HINT = "Log food or ask coach";
const LATE_HINT = "Snack or ask coach";
const TRAINING_HINT = "Log sets or ask coach";

/**
 * Holds the capture bar above the tabs, over the whole screen so it can rise
 * with the keyboard and still be tapped. The workout in progress docks above it.
 */
export default function CaptureDock() {
  const { color } = useColors();
  const rowHeight = useTabRowHeight();
  const training = usePathname().endsWith("/workout");
  const [typing, setTyping] = useState(false);
  const now = new Date(useVisitTime());
  const meals = useAllMeals();
  const rollover = dayRollover(useProfile().data);
  const isLateSnack = isLateNight(now) && slotAt(now, meals, rollover) === "snack";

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
            placeholder={training ? TRAINING_HINT : isLateSnack ? LATE_HINT : FOOD_HINT}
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
