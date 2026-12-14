import { Tabs } from "expo-router";
import { Icon, Label, NativeTabs } from "expo-router/unstable-native-tabs";
import { CircleUserRoundIcon, DumbbellIcon, HouseIcon, UtensilsIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import TabBar from "@/components/tabs/TabBar";
import { useTabBarHeight } from "@/components/tabs/tabBarHeight";
import CoachFab from "@/components/coach/CoachFab";
import ActiveWorkoutMiniBar from "@/components/workout/session/ActiveWorkoutMiniBar";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** Line icon for the custom bar: heavier stroke when selected, the app's icon family. */
function tabIcon(Glyph: LucideIcon) {
  return function TabIcon({ focused, color }: { focused: boolean; color: string }) {
    return <Glyph size={22} strokeWidth={focused ? 2.25 : 1.75} color={color} />;
  };
}

/**
 * Android: a JS tab bar (components/tabs/TabBar) so the log action can be a
 * real button and the icons match the rest of the app. The Material bottom
 * navigation can only draw five equal tabs, which made "Add" look disabled.
 */
function AndroidTabs() {
  const { color } = useColors();
  const tabBarHeight = useTabBarHeight();
  return (
    <View style={styles.root}>
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: color("bg") },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: tabIcon(HouseIcon) }} />
      <Tabs.Screen name="diet" options={{ title: "Diet", tabBarIcon: tabIcon(UtensilsIcon) }} />
      <Tabs.Screen name="add" options={{ title: "Add" }} />
      <Tabs.Screen name="workout" options={{ title: "Workout", tabBarIcon: tabIcon(DumbbellIcon) }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: tabIcon(CircleUserRoundIcon) }} />
    </Tabs>
      {/* The coach floats over every tab, home just above the bar; drag it anywhere. */}
      {tabBarHeight > 0 ? <CoachFab bottom={tabBarHeight + space.md} /> : null}
    </View>
  );
}

export default function TabLayout() {
  if (process.env.EXPO_OS === "android") return <AndroidTabs />;
  return <IOSTabs />;
}

/** iOS keeps the system tab bar: native materials, behaviors and placement. */
function IOSTabs() {
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const miniBarBottom = insets.bottom + 56;

  return (
    <View style={styles.root}>
      <NativeTabs
        tintColor={color("text")}
        backgroundColor={color("bg")}
        iconColor={{
          default: color("textTertiary"),
          selected: color("accent"),
        }}
        labelStyle={{
          default: { color: color("textTertiary") },
          selected: { color: color("text"), fontWeight: "600" },
        }}
        minimizeBehavior="onScrollDown"
      >
        <NativeTabs.Trigger name="index">
          <Label>Today</Label>
          <Icon sf={{ default: "house", selected: "house.fill" }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="diet">
          <Label>Diet</Label>
          <Icon sf={{ default: "fork.knife", selected: "fork.knife" }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="add">
          <Label>Add</Label>
          <Icon sf={{ default: "plus.circle", selected: "plus.circle.fill" }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="workout">
          <Label>Workout</Label>
          <Icon sf={{ default: "dumbbell", selected: "dumbbell.fill" }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile">
          <Label>Profile</Label>
          <Icon sf={{ default: "person.circle", selected: "person.circle.fill" }} />
        </NativeTabs.Trigger>
      </NativeTabs>

      <View pointerEvents="box-none" style={[styles.miniBar, { bottom: miniBarBottom }]}>
        <ActiveWorkoutMiniBar />
      </View>
      <CoachFab bottom={miniBarBottom + space.md} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  miniBar: {
    position: "absolute",
    left: space.lg,
    right: space.lg,
  },
});
