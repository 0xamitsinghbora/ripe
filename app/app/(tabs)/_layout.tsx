import Button from "@/components/ui/Button";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";
import { Tabs, useRouter } from "expo-router";
import {
  CircleUserRoundIcon,
  DumbbellIcon,
  HomeIcon,
  UtensilsIcon,
} from "lucide-react-native";
import { PressableProps, View } from "react-native";
import TabsAddButton from "@/components/tabs/TabsAddButton";
import ActiveWorkoutMiniBar from "@/components/workout/session/ActiveWorkoutMiniBar";

function TabBarButton(props: PressableProps) {
  return <Button {...props} />;
}
TabBarButton.displayName = "TabBarButton";

export default function TabLayout() {
  const router = useRouter();
  const { color } = useColors();
  const { t } = useTranslation();

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: color("foreground"),
          tabBarInactiveTintColor: color("mutedForeground", 0.5),
          animation: "shift",
          tabBarStyle: {
            backgroundColor: color("background"),
            borderColor: color("secondary"),
            borderTopWidth: 1,
            paddingHorizontal: 16,
          },
          tabBarButton: (props) => <TabBarButton {...props} />,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            tabBarLabel: t("tabs.today"),
            tabBarIcon: ({ color, size }) => (
              <HomeIcon color={color} strokeWidth={1.75} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="diet"
          options={{
            tabBarLabel: t("tabs.diet"),
            tabBarIcon: ({ color, size }) => (
              <UtensilsIcon color={color} strokeWidth={1.75} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="add"
          options={{
            tabBarLabel: "",
            tabBarIcon: () => null,
            tabBarButton: () => (
              <TabsAddButton
                onPress={() => {
                  router.push("/app/(add)/camera");
                }}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="workout"
          options={{
            tabBarLabel: t("tabs.workout"),
            tabBarIcon: ({ color, size }) => (
              <DumbbellIcon color={color} strokeWidth={1.75} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            tabBarLabel: t("tabs.profile"),
            tabBarIcon: ({ color, size }) => (
              <CircleUserRoundIcon color={color} strokeWidth={1.75} size={size} />
            ),
          }}
        />
      </Tabs>
      <ActiveWorkoutMiniBar />
    </View>
  );
}
