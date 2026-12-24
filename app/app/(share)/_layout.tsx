import { Stack } from "expo-router";
import useStackScreenOptions from "@/lib/ui/useStackScreenOptions";

export default function ShareLayout() {
  const options = useStackScreenOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="intake" options={{ title: "Shared with Ripe" }} />
    </Stack>
  );
}
