import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { PlusIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import ActiveWorkoutMiniBar from "@/components/workout/session/ActiveWorkoutMiniBar";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import getShadow from "@/lib/ui/getShadow";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import AddMenu from "./AddMenu";
import { FAB_SIZE, TAB_BAR_PADDING_TOP } from "./constants";


/** Routes that exist in the navigator but aren't drawn as tabs. */
const HIDDEN_ROUTES = new Set(["add"]);

/**
 * Cal AI-style bottom bar: a rounded pill holding the tabs, and a separate
 * black + button that opens the quick-add menu. The active-workout pill sits
 * above it. The bar is in normal layout flow, so screens end above it.
 */
export default function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { color } = useColors();
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: color("bg"), paddingBottom: insets.bottom + space.sm },
      ]}
    >
      <ActiveWorkoutMiniBar />

      <View style={styles.row}>
        <View style={[styles.pill, { backgroundColor: color("surface") }]}>
          {state.routes.map((route, index) => {
            if (HIDDEN_ROUTES.has(route.name)) return null;
            const { options } = descriptors[route.key];
            const focused = state.index === index;
            const tint = focused ? color("text") : color("textTertiary");
            const label =
              typeof options.tabBarLabel === "string" ? options.tabBarLabel : (options.title ?? route.name);

            const onPress = () => {
              const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) {
                haptic.light();
                navigation.navigate(route.name, route.params);
              }
            };

            return (
              <PressableScale
                key={route.key}
                onPress={onPress}
                onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                scaleTo={0.92}
                style={styles.tab}
              >
                {options.tabBarIcon?.({ focused, color: tint, size: 22 })}
                {/* Tab labels share a fixed-width pill; cap scaling like native tab bars do. */}
                <Text
                  variant="caption"
                  color={tint}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                  style={focused ? styles.activeLabel : null}
                >
                  {label}
                </Text>
              </PressableScale>
            );
          })}
        </View>

        <PressableScale
          feedback="light"
          onPress={() => {
            setMenuOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={t("tabs.add")}
          style={[styles.fab, { backgroundColor: color("accent") }, getShadow("floating")]}
        >
          <PlusIcon size={28} strokeWidth={2} color={color("onAccent")} />
        </PressableScale>
      </View>

      <AddMenu
        visible={menuOpen}
        onClose={() => {
          setMenuOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: space.lg,
    paddingTop: TAB_BAR_PADDING_TOP,
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  pill: {
    flex: 1,
    height: FAB_SIZE,
    borderRadius: radius.full,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: space.sm,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    height: "100%",
  },
  activeLabel: {
    fontWeight: "600",
  },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
