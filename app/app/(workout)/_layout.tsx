import { Stack } from "expo-router/stack";
import { useTranslation } from "@/lib/i18n";
import { navTitleStyle } from "@/lib/ui/fonts";
import useColors from "@/lib/ui/useColors";

export default function WorkoutLayout() {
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
      <Stack.Screen name="activity" options={{ title: t("workout.activity") }} />
      <Stack.Screen name="exercises" options={{ title: t("workout.exercises") }} />
      <Stack.Screen name="voice-log" options={{ title: t("voiceWorkout.screenTitle") }} />
      <Stack.Screen name="settings" options={{ title: t("workout.workoutSettings") }} />
      <Stack.Screen name="statistics/bodyweight" options={{ title: t("workout.bodyweight") }} />
      <Stack.Screen name="exercise/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="statistics/score/index" options={{ headerShown: false }} />
      <Stack.Screen name="statistics/score/[id]" options={{ headerShown: false }} />
    </Stack>
  );
}
