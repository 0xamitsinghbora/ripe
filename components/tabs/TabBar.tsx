import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { setTabRowHeight, useCaptureDockHeight } from "./tabBarHeight";

/** Routes that still open by link but have no tab. */
const HIDDEN: readonly string[] = ["add"];

/**
 * The Android tab bar: four plain tabs on the screen background (iOS keeps the
 * system bar). It leaves room above itself for the capture bar, which is drawn
 * over the whole screen so it can rise with the keyboard.
 */
export default function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { color } = useColors();
  const dockHeight = useCaptureDockHeight();

  return (
    <View style={{ backgroundColor: color("bg"), paddingTop: dockHeight }}>
      <View
        accessibilityRole="tablist"
        style={[styles.row, { paddingBottom: insets.bottom + space.sm }]}
        onLayout={(e) => {
          setTabRowHeight(e.nativeEvent.layout.height);
        }}
      >
        {state.routes.map((route, index) => {
          if (HIDDEN.includes(route.name)) return null;
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label = options.title ?? route.name;
          const tint = color(focused ? "text" : "textTertiary");
          return (
            <PressableScale
              key={route.key}
              scaleTo={0.94}
              onPress={() => {
                const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) {
                  haptic.selection();
                  navigation.navigate(route.name, route.params);
                }
              }}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              style={styles.tab}
            >
              {options.tabBarIcon?.({ focused, color: tint, size: 22 })}
              {/* Fixed-width tabs: cap scaling the way native tab bars do. */}
              <Text
                variant="caption"
                weight={focused ? "800" : "600"}
                color={tint}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                {label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", paddingTop: space.xs },
  tab: { flex: 1, minHeight: minTouch, alignItems: "center", justifyContent: "center", gap: 2 },
});
