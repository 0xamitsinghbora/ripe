import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Redirect } from "expo-router";
import { Stack } from "expo-router/stack";
import { useTheme } from "@/context/ThemeContext";
import useProfileStatus from "@/lib/hooks/useProfileStatus";
import { useTranslation } from "@/lib/i18n";
import useNotificationRoutes from "@/lib/notifications/useNotificationRoutes";
import { navTitleStyle } from "@/lib/ui/fonts";
import useColors from "@/lib/ui/useColors";

export default function AppLayout() {
  const { hasCompletedOnboarding } = useProfileStatus();
  const { scheme } = useTheme();
  const { color } = useColors();
  const { t } = useTranslation();

  useNotificationRoutes(hasCompletedOnboarding);

  if (!hasCompletedOnboarding) {
    return <Redirect href="/onboarding" />;
  }

  const baseTheme = scheme === "dark" ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      background: color("bg"),
      card: color("bg"),
      text: color("text"),
      border: color("border"),
      primary: color("accent"),
    },
  };

  return (
    <ThemeProvider value={navigationTheme}>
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
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(mealPlan)" options={{ headerShown: false }} />
        <Stack.Screen name="(settings)" options={{ headerShown: false }} />
        <Stack.Screen name="(workout)" options={{ headerShown: false }} />
        <Stack.Screen name="(add)/camera" options={{ headerShown: false }} />
        <Stack.Screen name="(add)/manual-meal" options={{ title: t("manualMeal.addMeal") }} />
        <Stack.Screen name="(home)/weekly-report" options={{ title: t("weeklyReport.title") }} />
        <Stack.Screen name="(home)/calories" options={{ title: t("nutrition.calories") }} />
        <Stack.Screen name="(home)/protein" options={{ title: t("nutrition.protein") }} />
        <Stack.Screen name="(home)/nutrients" options={{ title: "" }} />
        <Stack.Screen name="(meal)/meal" options={{ headerShown: false }} />
        <Stack.Screen name="(meal)/fix-meal" options={{ title: t("meal.fixResults") }} />
        <Stack.Screen name="(meal)/mealNutrients" options={{ title: "" }} />
        <Stack.Screen name="(mealItem)/mealItem" options={{ title: "" }} />
        <Stack.Screen name="(mealItem)/mealItemNutrients" options={{ title: "" }} />
        <Stack.Screen
          name="paywall"
          options={{
            headerShown: false,
            presentation: "modal",
            animation: "slide_from_bottom",
          }}
        />
      </Stack>
    </ThemeProvider>
  );
}
