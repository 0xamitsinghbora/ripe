import { Stack } from "expo-router/stack";
import { useTranslation } from "@/lib/i18n";
import { navTitleStyle } from "@/lib/ui/fonts";
import useColors from "@/lib/ui/useColors";

export default function SettingsLayout() {
  const { color } = useColors();
  const { t } = useTranslation();

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: color("bg") },
        headerTintColor: color("text"),
        headerTitleStyle: { ...navTitleStyle, color: color("text") },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: color("bg") },
      }}
    >
      <Stack.Screen name="account" options={{ title: t("account.title") }} />
      <Stack.Screen name="containers" options={{ title: t("containers.title") }} />
      <Stack.Screen name="cycle" options={{ title: t("cycle.title") }} />
      <Stack.Screen name="design-system" options={{ title: "Design system" }} />
      <Stack.Screen name="feedback" options={{ title: t("feedback.title") }} />
      <Stack.Screen name="generateMacroTargets" options={{ headerShown: false }} />
      <Stack.Screen name="health" options={{ title: t("healthConnect.title") }} />
      <Stack.Screen name="household" options={{ title: t("household.title") }} />
      <Stack.Screen name="language" options={{ title: t("settings.language") }} />
      {/* The screen's own big question is its title; the bar just holds Back. */}
      <Stack.Screen name="look" options={{ title: "" }} />
      <Stack.Screen name="macroSplit" options={{ title: t("macroSplit.title") }} />
      <Stack.Screen name="notifications" options={{ title: t("notificationSettings.title") }} />
      <Stack.Screen name="scaleUnit" options={{ title: t("settings.scaleUnit") }} />
      <Stack.Screen name="tape" options={{ title: t("measure.accurate") }} />
      <Stack.Screen name="theme" options={{ title: t("settings.appearance") }} />
      <Stack.Screen name="units" options={{ title: t("settings.unitsAndRegion") }} />
    </Stack>
  );
}
