import { useRouter } from "expo-router";
import { ClockIcon, ShoppingCartIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import IconTile from "@/components/ui/IconTile";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { nextPrepCard } from "@/lib/mealPlan/foodTab";
import useFoodName from "@/lib/mealPlan/useFoodName";
import useShoppingList from "@/lib/mealPlan/useShoppingList";
import type { FamilyKey } from "@/lib/ui/tokens";
import type { DietPlan } from "@/shared/plans";

/** The shopping list and the next thing to prep, one tap from the plan. */
export default function DietShortcuts({ plan }: { plan: DietPlan }) {
  const router = useRouter();
  const foodName = useFoodName();
  const { left, isPaused } = useShoppingList();
  const prep = nextPrepCard(plan, new Date(), foodName);
  return (
    <View style={styles.row}>
      <ShortcutCard
        family="fiber"
        icon={ShoppingCartIcon}
        title="Shopping list"
        detail={isPaused ? "Paused while you travel" : left === 0 ? "All done" : left === 1 ? "1 item left" : `${left} items left`}
        onPress={() => {
          router.push("/app/(mealPlan)/shopping");
        }}
      />
      <ShortcutCard
        family="water"
        icon={ClockIcon}
        {...prep}
        onPress={() => {
          router.push("/app/(mealPlan)/prep");
        }}
      />
    </View>
  );
}

function ShortcutCard(props: { family: FamilyKey; icon: LucideIcon; title: string; detail: string; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${props.title}, ${props.detail}`}
      onPress={props.onPress}
      style={styles.card}
    >
      <Surface padding="none" style={styles.inside}>
        <IconTile family={props.family} icon={props.icon} size={40} />
        <View>
          <Text weight="700">{props.title}</Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={2}>
            {props.detail}
          </Text>
        </View>
      </Surface>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10 },
  card: { flex: 1, minWidth: 0 },
  inside: { flex: 1, padding: 14, gap: 10 },
});
