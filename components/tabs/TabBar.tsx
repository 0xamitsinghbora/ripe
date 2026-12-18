import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { PlusIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import ActiveWorkoutMiniBar from "@/components/workout/session/ActiveWorkoutMiniBar";
import getShadow from "@/lib/ui/getShadow";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { setTabBarHeight } from "./tabBarHeight";

/** The route drawn as the center log button instead of a tab. */
const LOG_ROUTE = "add";

/**
 * Floating pill tab bar (Android; iOS keeps the system bar). Four quiet tabs
 * around one vibrant accent "log" button, lifted clear of the bottom inset and
 * styled from the active theme's semantic tokens.
 */
export default function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { color } = useColors();

  const pillBg = color("surface");
  const pillBorder = color("border", 0.75);
  const activeSlotBg = color("fill", 0.9);
  const activeAccent = color("accent");
  const onActiveAccent = color("onAccent");
  const activeText = color("text");
  const inactiveTint = color("textSecondary");
  const rippleColor = color("fill");

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: color("bg"),
          paddingBottom: Math.max(insets.bottom, space.sm),
        },
      ]}
      onLayout={(e) => {
        setTabBarHeight(e.nativeEvent.layout.height);
      }}
    >
      {/* In flow above the pill, so a workout in progress never covers content. */}
      <View pointerEvents="box-none" style={styles.mini}>
        <ActiveWorkoutMiniBar />
      </View>

      <View
        style={[
          styles.pill,
          continuousCurve,
          getShadow("floating"),
          {
            backgroundColor: pillBg,
            borderColor: pillBorder,
          },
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
              <View key={route.key} style={styles.centerSlot}>
                <PressableScale
                  scaleTo={0.94}
                  feedback="light"
                  onPress={onPress}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: focused }}
                  style={[styles.log, { backgroundColor: activeAccent }]}
                >
                  <PlusIcon size={22} strokeWidth={2.5} color={onActiveAccent} />
                </PressableScale>
              </View>
            );
          }

          const iconColor = focused ? activeAccent : inactiveTint;
          return (
            <PressableScale
              key={route.key}
              scaleTo={0.94}
              feedback="none"
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              android_ripple={{ color: rippleColor, borderless: true, radius: 28 }}
              style={[
                styles.slot,
                continuousCurve,
                focused ? { backgroundColor: activeSlotBg } : null,
              ]}
            >
              {options.tabBarIcon?.({ focused, color: iconColor, size: 20 })}
              {/* Fixed-width slots: cap scaling the way native tab bars do. */}
              <Text
                variant="caption"
                weight={focused ? "600" : "500"}
                color={focused ? activeText : inactiveTint}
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
  wrapper: {
    paddingTop: space.xs,
  },
  mini: {
    paddingHorizontal: gutter,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: gutter,
    padding: 5,
    gap: 2,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  slot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minHeight: 50,
    borderRadius: radius.full,
    paddingHorizontal: space.xs,
  },
  centerSlot: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.xs,
  },
  log: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
});
