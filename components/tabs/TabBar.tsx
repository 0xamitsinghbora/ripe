import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { PlusIcon } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import ActiveWorkoutMiniBar from "@/components/workout/session/ActiveWorkoutMiniBar";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { setTabBarHeight } from "./tabBarHeight";

/** The route drawn as the center log button instead of a tab. */
const LOG_ROUTE = "add";

/**
 * Docked tab bar (Android; iOS keeps the system bar). Sits on the page ground
 * behind a hairline, never floating. Four quiet tabs in the app's own line
 * icons around one accent "log" button, because logging is the reason the app
 * is opened. Switching tabs happens hundreds of times a week, so nothing
 * animates: the marker and color just change.
 */
export default function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { color } = useColors();

  return (
    <View
      style={{ backgroundColor: color("bg") }}
      onLayout={(e) => {
        setTabBarHeight(e.nativeEvent.layout.height);
      }}
    >
      {/* In flow above the bar, so a workout in progress never covers content. */}
      <View pointerEvents="box-none" style={styles.mini}>
        <ActiveWorkoutMiniBar />
      </View>

      <View
        style={[
          styles.bar,
          { borderTopColor: color("border"), paddingBottom: Math.max(insets.bottom, space.sm) },
        ]}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label = typeof options.tabBarLabel === "string" ? options.tabBarLabel : (options.title ?? route.name);

          const onPress = () => {
            const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              haptic.selection();
              navigation.navigate(route.name, route.params);
            }
          };

          if (route.name === LOG_ROUTE) {
            return (
              <View key={route.key} style={styles.slot}>
                <PressableScale
                  scaleTo={0.94}
                  feedback="light"
                  onPress={onPress}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: focused }}
                  style={[styles.log, { backgroundColor: color("accent") }]}
                >
                  <PlusIcon size={24} strokeWidth={2.5} color={color("onAccent")} />
                </PressableScale>
              </View>
            );
          }

          const tint = focused ? color("accent") : color("textSecondary");
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              android_ripple={{ color: color("fill"), borderless: true, radius: 32 }}
              style={styles.slot}
            >
              {/* The marker sits on the hairline: the bar's one bit of ornament. */}
              <View
                style={[styles.marker, { backgroundColor: focused ? color("accent") : "transparent" }]}
              />
              {options.tabBarIcon?.({ focused, color: tint, size: 22 })}
              {/* Fixed-width slots: cap scaling the way native tab bars do. */}
              <Text
                variant="caption"
                weight={focused ? "600" : "500"}
                color={focused ? color("text") : color("textSecondary")}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mini: {
    paddingHorizontal: gutter,
  },
  bar: {
    flexDirection: "row",
    alignItems: "stretch",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.xs,
  },
  slot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    minHeight: 60,
    paddingTop: space.xs,
  },
  marker: {
    position: "absolute",
    top: -1,
    width: 20,
    height: 2.5,
    borderRadius: radius.full,
  },
  log: {
    width: 56,
    height: 42,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
});
