import { ClockIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { mealSlot } from "@/components/meal/mealSlot";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import type { DietPlanMeal } from "@/shared/plans";
import { formatInteger } from "@/shared/math";

type Props = {
  meal: DietPlanMeal;
  /** "Dinner" */
  slot: string;
  /** Prep and cooking together; unset until the recipe is there. */
  minutes?: number;
};

/** What the meal is and what it gives, under a band in its slot's colour. */
export default function RecipeHero({ meal, slot, minutes }: Props) {
  const { color } = useColors();
  const { family, icon: Glyph } = mealSlot(meal.mealType);
  const { tint, ink } = useColorFamily(family);
  const macros = meal.totalMacros;
  const facts = [
    `${formatInteger(meal.totalCalories)} kcal`,
    ...(macros
      ? [`${Math.round(macros.protein)} g protein`, `${Math.round(macros.carbs)} g carbs`, `${Math.round(macros.fat)} g fat`]
      : []),
  ];
  return (
    <View style={styles.hero}>
      <View style={[styles.band, continuousCurve, { backgroundColor: tint }]}>
        <Glyph size={44} strokeWidth={1.75} color={ink} />
      </View>
      <View style={styles.text}>
        <View style={styles.slot}>
          <Text variant="subhead" weight="600" tone="textSecondary">
            {slot}
          </Text>
          {minutes ? (
            <>
              <ClockIcon size={14} strokeWidth={2} color={color("textSecondary")} />
              <Text variant="subhead" weight="600" tone="textSecondary" numeric>
                {`${minutes} min`}
              </Text>
            </>
          ) : null}
        </View>
        <Title variant="title1">{meal.name}</Title>
        <Text variant="subhead" weight="500" tone="textSecondary" numeric>
          {facts.join(" · ")}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.lg },
  band: { height: 120, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  text: { gap: space.xs },
  slot: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
