import { Stack } from "expo-router/stack";
import { screenTestIdLayout } from "@/components/ui/screen/screenTestIdLayout";
import useStackScreenOptions from "@/lib/ui/useStackScreenOptions";

const screenLayout = screenTestIdLayout("workout");

export default function WorkoutLayout() {
  const screenOptions = useStackScreenOptions();

  return (
    <Stack screenOptions={screenOptions} screenLayout={screenLayout}>
      <Stack.Screen name="voice-log" options={{ title: "Log by voice" }} />
      <Stack.Screen name="import" options={{ title: "Check workout" }} />
      <Stack.Screen name="statistics/bodyweight" options={{ title: "Progress" }} />
      <Stack.Screen name="generate" options={{ headerShown: false }} />
      <Stack.Screen name="preview" options={{ headerShown: false }} />
      <Stack.Screen name="history" options={{ title: "History" }} />
      <Stack.Screen name="session" options={{ title: "Workout" }} />
    </Stack>
  );
}
