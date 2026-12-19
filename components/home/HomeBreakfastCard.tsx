import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { mealSlot } from "@/components/meal/mealSlot";
import IconTile from "@/components/ui/IconTile";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useMealPlan } from "@/lib/db/hooks";
import { breakfastAhead } from "@/lib/home/breakfastAhead";
import { space } from "@/lib/ui/tokens";

/** Late at night: the next breakfast on the plan, and what to do for it before bed. */
export default function HomeBreakfastCard({ now }: { now: number }) {
  const router = useRouter();
  const plan = useMealPlan();
  const ahead = plan ? breakfastAhead(plan, new Date(now)) : null;
  if (!ahead) return null;
  const look = mealSlot("breakfast");
  const overline = `${ahead.isTomorrow ? "Tomorrow" : "This morning"} · Breakfast`;
  return (
    <PressableScale
      scaleTo={0.99}
      accessibilityRole="button"
      accessibilityLabel={[overline, ahead.name, ahead.prep].filter(Boolean).join(", ")}
      accessibilityHint="Opens your meals"
      onPress={() => {
        router.navigate("/app/(tabs)/diet");
      }}
    >
      <Surface padding="none" style={styles.card}>
        <IconTile family={look.family} icon={look.icon} size={52} />
        <View style={styles.text}>
          <Text variant="overline" tone="textSecondary">
            {overline}
          </Text>
          <Text weight="700" numberOfLines={2}>
            {ahead.name}
          </Text>
          {ahead.prep ? (
            <Text variant="caption" tone="textSecondary">
              {ahead.prep}
            </Text>
          ) : null}
        </View>
      </Surface>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space.md, padding: 14 },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
