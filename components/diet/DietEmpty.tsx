import { useRouter } from "expo-router";
import { BookIcon, CookingPotIcon, RepeatIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import TileRow from "@/components/ui/TileRow";
import { mealSlot } from "@/components/meal/mealSlot";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useFrequentFoods, useRecipes } from "@/lib/db/hooks";
import { namesLine } from "@/lib/mealPlan/foodTab";
import { space } from "@/lib/ui/tokens";
import { formatInteger } from "@/shared/math";

const SLOTS = ["breakfast", "lunch", "snack", "dinner"] as const;

/** FD-01: what a plan gives, one button, and the quick ways to log without one. */
export default function DietEmpty({ calories, onMake }: { calories: number; onMake: () => void }) {
  const router = useRouter();
  const usual = useFrequentFoods(6);
  const recipes = useRecipes();
  const openMine = () => {
    router.push({ pathname: "/app/(add)/manual-meal", params: { mode: "saved" } });
  };
  return (
    <View style={styles.wrap}>
      <Surface style={styles.card}>
        <View style={styles.tiles}>
          {SLOTS.map((slot) => (
            <IconTile key={slot} {...mealSlot(slot)} />
          ))}
        </View>
        <Text variant="title2" weight="800">
          {`A week of meals that hit ${formatInteger(calories)} kcal, from food you already like`}
        </Text>
        <Text tone="textSecondary">Takes a minute. You can swap any meal.</Text>
        <Button size="lg" onPress={onMake}>
          Make my plan
        </Button>
      </Surface>
      <ListSection title="Or just log what you eat">
        {usual.length > 0 ? (
          <TileRow
            family="fiber"
            icon={RepeatIcon}
            title="Your usual meals"
            subtitle={namesLine(usual.map((food) => food.item.name))}
            onPress={openMine}
          />
        ) : null}
        {recipes.length > 0 ? (
          <TileRow
            family="carbs"
            icon={BookIcon}
            title="Recipes you saved"
            subtitle={recipes.length === 1 ? "1 recipe" : `${recipes.length} recipes`}
            onPress={openMine}
          />
        ) : null}
        <TileRow
          family="protein"
          icon={CookingPotIcon}
          title="Craving something?"
          subtitle="Get a version that fits your day"
          onPress={() => {
            router.push("/app/(mealPlan)/craving");
          }}
        />
      </ListSection>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space["2xl"] },
  card: { gap: 14 },
  tiles: { flexDirection: "row", gap: 6 },
});
