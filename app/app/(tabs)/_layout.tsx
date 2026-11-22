import TabBar from "@/components/tabs/TabBar";
import { useTranslation } from "@/lib/i18n";
import { Tabs } from "expo-router";
import {
  CircleUserRoundIcon,
  DumbbellIcon,
  HomeIcon,
  UtensilsIcon,
  type LucideIcon,
} from "lucide-react-native";

function tabIcon(Icon: LucideIcon) {
  function TabIcon({ color, size, focused }: { color: string; size: number; focused: boolean }) {
    return <Icon color={color} size={size} strokeWidth={focused ? 2.25 : 1.75} />;
  }
  return TabIcon;
}

export default function TabLayout() {
  const { t } = useTranslation();

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, animation: "shift" }}
    >
      <Tabs.Screen name="index" options={{ tabBarLabel: t("tabs.today"), tabBarIcon: tabIcon(HomeIcon) }} />
      <Tabs.Screen name="diet" options={{ tabBarLabel: t("tabs.diet"), tabBarIcon: tabIcon(UtensilsIcon) }} />
      {/* Kept as a route for deep links; the + button replaces it in the bar. */}
      <Tabs.Screen name="add" options={{ href: null }} />
      <Tabs.Screen name="workout" options={{ tabBarLabel: t("tabs.workout"), tabBarIcon: tabIcon(DumbbellIcon) }} />
      <Tabs.Screen
        name="profile"
        options={{ tabBarLabel: t("tabs.profile"), tabBarIcon: tabIcon(CircleUserRoundIcon) }}
      />
    </Tabs>
  );
}
