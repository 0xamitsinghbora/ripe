import { Stack } from "expo-router/stack";
import { Platform } from "react-native";
import { screenTestIdLayout } from "@/components/ui/screen/screenTestIdLayout";
import useStackScreenOptions from "@/lib/ui/useStackScreenOptions";

const screenLayout = screenTestIdLayout("settings");

export default function SettingsLayout() {
  const screenOptions = useStackScreenOptions();

  return (
    <Stack screenOptions={screenOptions} screenLayout={screenLayout}>
      <Stack.Screen name="about" options={{ title: "About you" }} />
      <Stack.Screen name="account" options={{ title: "Account, data and help" }} />
      <Stack.Screen name="delete-account" options={{ title: "Delete account" }} />
      <Stack.Screen name="goal" options={{ title: "Change goal" }} />
      <Stack.Screen name="targets" options={{ title: "Daily targets" }} />
      <Stack.Screen name="cycle" options={{ title: "Cycle" }} />
      <Stack.Screen name="skin" options={{ title: "Skin" }} />
      <Stack.Screen name="generateMacroTargets" options={{ headerShown: false }} />
      <Stack.Screen name="health" options={{ title: Platform.OS === "ios" ? "Apple Health" : "Health Connect" }} />
      <Stack.Screen name="health-markers" options={{ title: "Health markers" }} />
      <Stack.Screen name="family" options={{ title: "Family" }} />
      <Stack.Screen name="household" options={{ title: "Household" }} />
      {/* The screen's own big question is its title; the bar just holds Back. */}
      <Stack.Screen name="look" options={{ title: "" }} />
      <Stack.Screen name="notifications" options={{ title: "Reminders" }} />
      <Stack.Screen name="pause" options={{ title: "Pause my plan" }} />
      <Stack.Screen name="pro" options={{ title: "Ripe Pro" }} />
      <Stack.Screen name="tape" options={{ title: "Measurements" }} />
      <Stack.Screen name="theme" options={{ title: "Appearance" }} />
      <Stack.Screen name="units" options={{ title: "Units" }} />
    </Stack>
  );
}
