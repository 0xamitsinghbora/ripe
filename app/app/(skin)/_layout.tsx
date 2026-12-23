import { Stack } from "expo-router/stack";
import { screenTestIdLayout } from "@/components/ui/screen/screenTestIdLayout";
import useStackScreenOptions from "@/lib/ui/useStackScreenOptions";

const screenLayout = screenTestIdLayout("skin");

export default function SkinLayout() {
  const screenOptions = useStackScreenOptions();

  return (
    <Stack screenOptions={screenOptions} screenLayout={screenLayout}>
      <Stack.Screen name="index" options={{ title: "Skin Sense" }} />
      <Stack.Screen name="check-in" options={{ title: "Photo check-in" }} />
      <Stack.Screen name="scan" options={{ title: "Ingredient checker" }} />
    </Stack>
  );
}
