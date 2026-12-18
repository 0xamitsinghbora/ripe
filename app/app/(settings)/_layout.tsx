import { Stack } from "expo-router/stack";
import { screenTestIdLayout } from "@/components/ui/screen/screenTestIdLayout";
import useStackScreenOptions from "@/lib/ui/useStackScreenOptions";

const screenLayout = screenTestIdLayout("settings");

export default function SettingsLayout() {
  const screenOptions = useStackScreenOptions();

  return (
    <Stack screenOptions={screenOptions} screenLayout={screenLayout}>
      <Stack.Screen name="about" options={{ title: "About you" }} />
      <Stack.Screen name="cycle" options={{ title: "Period tracking" }} />
      <Stack.Screen name="generateMacroTargets" options={{ headerShown: false }} />
      <Stack.Screen name="health" options={{ title: "Health Connect" }} />
      <Stack.Screen name="family" options={{ title: "Family" }} />
      <Stack.Screen name="household" options={{ title: "Household kitchen" }} />
      {/* The screen's own big question is its title; the bar just holds Back. */}
      <Stack.Screen name="look" options={{ title: "" }} />
      <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
      <Stack.Screen name="pro" options={{ title: "Ripe Pro" }} />
      <Stack.Screen name="tape" options={{ title: "Make my plan more accurate" }} />
      <Stack.Screen name="theme" options={{ title: "Appearance" }} />
      <Stack.Screen name="units" options={{ title: "Units & schedule" }} />
    </Stack>
  );
}
