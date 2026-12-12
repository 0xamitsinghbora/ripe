import { Href, Redirect } from "expo-router";
import { Stack } from "expo-router/stack";
import useSafetyGate from "@/lib/body/useSafetyGate";
import { useTranslation } from "@/lib/i18n";
import useColors from "@/lib/ui/useColors";

export default function MealPlanLayout() {
  const { hidesTargets } = useSafetyGate();
  const { color } = useColors();
  const { t } = useTranslation();

  // Safety gates (ISS-021/022): no meal plans, from any entry point. The Diet
  // tab says why.
  if (hidesTargets) return <Redirect href={"/app/(tabs)/diet" as Href} />;

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: color("bg") },
        headerTintColor: color("text"),
        headerTitleStyle: { color: color("text") },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: color("bg") },
        animation: "slide_from_right",
      }}
    >
      <Stack.Screen name="index" options={{ title: t("addMenu.mealPlan") }} />
      <Stack.Screen name="craving" options={{ title: t("craving.title") }} />
      <Stack.Screen name="prep" options={{ title: t("prep.title") }} />
      <Stack.Screen name="recipe" options={{ title: t("recipe.title") }} />
      <Stack.Screen name="shopping" options={{ title: t("shopping.title") }} />
      <Stack.Screen name="nutrition" options={{ title: t("dietPlan.todaysMeals") }} />
      <Stack.Screen name="generate" options={{ headerShown: false }} />
    </Stack>
  );
}
