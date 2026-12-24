import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Redirect } from "expo-router";
import { Stack } from "expo-router/stack";
import HealthConsentGate from "@/components/account/HealthConsentGate";
import MomentWatcher from "@/components/moments/MomentWatcher";
import InstagramWatchHost from "@/components/share/InstagramWatchHost";
import { useTheme } from "@/context/ThemeContext";
import { useProfile } from "@/lib/db/hooks";
import useNotificationRoutes from "@/lib/notifications/useNotificationRoutes";
import { screenTestIdLayout } from "@/components/ui/screen/screenTestIdLayout";
import useStackScreenOptions from "@/lib/ui/useStackScreenOptions";
import useColors from "@/lib/ui/useColors";
import useRestNotification from "@/lib/workout/useRestNotification";

const screenLayout = screenTestIdLayout("");
/** A full-screen moment that opens by itself: no header, its own buttons. */
const MOMENT = { headerShown: false, animation: "fade" } as const;

export default function AppLayout() {
  const { hasCompletedOnboarding } = useProfile();
  const { scheme } = useTheme();
  const { color } = useColors();
  const screenOptions = useStackScreenOptions();

  useNotificationRoutes(hasCompletedOnboarding);
  useRestNotification();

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
      <MomentWatcher />
      <InstagramWatchHost />
      <HealthConsentGate />
      <Stack screenOptions={screenOptions} screenLayout={screenLayout}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(mealPlan)" options={{ headerShown: false }} />
        <Stack.Screen name="(settings)" options={{ headerShown: false }} />
        <Stack.Screen name="(skin)" options={{ headerShown: false }} />
        <Stack.Screen name="(share)" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="(workout)" options={{ headerShown: false }} />
        <Stack.Screen name="(add)/camera" options={{ headerShown: false }} />
        <Stack.Screen name="(add)/menu" options={{ headerShown: false }} />
        <Stack.Screen name="(add)/manual-meal" options={{ title: "Add meal" }} />
        <Stack.Screen name="(add)/product" options={{ title: "Barcode" }} />
        <Stack.Screen name="(home)/weekly-report" options={{ title: "Your week" }} />
        <Stack.Screen name="(home)/weekly-summary" options={{ title: "52-week summary" }} />
        <Stack.Screen name="(home)/calories" options={{ title: "Calories" }} />
        <Stack.Screen name="(home)/protein" options={{ title: "Protein" }} />
        <Stack.Screen name="(home)/nutrients" options={{ title: "" }} />
        <Stack.Screen name="(home)/progress" options={{ title: "Progress" }} />
        <Stack.Screen name="(home)/photos" options={{ title: "Progress photos" }} />
        <Stack.Screen name="(home)/future-self" options={{ title: "You at your goal" }} />
        <Stack.Screen name="(home)/milestone" options={MOMENT} />
        <Stack.Screen name="(home)/goal-reached" options={MOMENT} />
        <Stack.Screen name="(home)/coming-back" options={MOMENT} />
        <Stack.Screen name="(meal)/meal" options={{ headerShown: false }} />
        <Stack.Screen name="(meal)/fix-meal" options={{ title: "Fix this meal" }} />
        <Stack.Screen name="(meal)/mealNutrients" options={{ title: "" }} />
        <Stack.Screen name="(mealItem)/mealItem" options={{ title: "" }} />
        <Stack.Screen name="(mealItem)/mealItemNutrients" options={{ title: "" }} />
        <Stack.Screen
          name="(coach)/coach"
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
