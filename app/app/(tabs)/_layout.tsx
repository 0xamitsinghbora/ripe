import { Tabs } from "expo-router";
import { Icon, Label, NativeTabs } from "expo-router/unstable-native-tabs";
import { CircleUserRoundIcon, DumbbellIcon, HouseIcon, UtensilsIcon, type LucideIcon } from "lucide-react-native";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import TabBar from "@/components/tabs/TabBar";
import CaptureDock from "@/components/capture/CaptureDock";
import { setTabRowHeight } from "@/components/tabs/tabBarHeight";
import useWakingDay from "@/lib/progress/useWakingDay";
import useColors from "@/lib/ui/useColors";

/** Line icon for the custom bar: heavier stroke when selected, the app's icon family. */
function tabIcon(Glyph: LucideIcon) {
  return function TabIcon({ focused, color }: { focused: boolean; color: string }) {
    return <Glyph size={22} strokeWidth={focused ? 2.3 : 1.8} color={color} />;
  };
}

/**
 * Android: a JS tab bar (components/tabs/TabBar) so the icons match the rest
 * of the app. The capture bar sits above it on every tab.
 */
function AndroidTabs() {
  const { color } = useColors();
  // Left open overnight: the tabs start again on the new day. What's typed in the capture bar stays.
  const day = useWakingDay();
  return (
    <View style={styles.root}>
      <Tabs
        key={day}
        tabBar={(props) => <TabBar {...props} />}
        detachInactiveScreens
        screenOptions={{
          headerShown: false,
          freezeOnBlur: true,
          sceneStyle: { backgroundColor: color("bg") },
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: tabIcon(HouseIcon) }} />
        <Tabs.Screen name="diet" options={{ title: "Food", tabBarIcon: tabIcon(UtensilsIcon) }} />
        <Tabs.Screen name="workout" options={{ title: "Train", tabBarIcon: tabIcon(DumbbellIcon) }} />
        <Tabs.Screen name="profile" options={{ title: "You", tabBarIcon: tabIcon(CircleUserRoundIcon) }} />
      </Tabs>
      <CaptureDock />
    </View>
  );
}

export default function TabLayout() {
  if (process.env.EXPO_OS === "android") return <AndroidTabs />;
  return <IOSTabs />;
}

/** The system tab bar above the bottom inset. */
const IOS_TAB_BAR = 56;

/** iOS keeps the system tab bar: native materials, behaviors and placement. */
function IOSTabs() {
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const day = useWakingDay();
  useEffect(() => {
    setTabRowHeight(insets.bottom + IOS_TAB_BAR);
  }, [insets.bottom]);

  return (
    <View style={styles.root}>
      <NativeTabs
        key={day}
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
          <Label>Food</Label>
          <Icon sf={{ default: "fork.knife", selected: "fork.knife" }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="workout">
          <Label>Train</Label>
          <Icon sf={{ default: "dumbbell", selected: "dumbbell.fill" }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile">
          <Label>You</Label>
          <Icon sf={{ default: "person.circle", selected: "person.circle.fill" }} />
        </NativeTabs.Trigger>
      </NativeTabs>
      <CaptureDock />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
