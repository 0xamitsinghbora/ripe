import { Stack } from "expo-router/stack";
import { screenTestIdLayout } from "@/components/ui/screen/screenTestIdLayout";
import useStackScreenOptions from "@/lib/ui/useStackScreenOptions";

const screenLayout = screenTestIdLayout("mealPlan");

export default function MealPlanLayout() {
  const screenOptions = useStackScreenOptions();

  return (
    <Stack screenOptions={{ ...screenOptions, animation: "slide_from_right" }} screenLayout={screenLayout}>
      <Stack.Screen name="index" options={{ title: "Meal plan" }} />
      <Stack.Screen name="craving" options={{ title: "Craving" }} />
      <Stack.Screen name="import" options={{ title: "Import recipe" }} />
      <Stack.Screen name="prep" options={{ title: "Prep ahead" }} />
      <Stack.Screen name="family-prep" options={{ title: "Cooking for the family" }} />
      <Stack.Screen name="recipe" options={{ title: "" }} />
      <Stack.Screen name="shopping" options={{ title: "Shopping list" }} />
      <Stack.Screen name="nutrition" options={{ title: "This week's plan" }} />
      <Stack.Screen name="generate" options={{ headerShown: false }} />
    </Stack>
  );
}
