import { useRouter } from "expo-router";
import { ChefHatIcon, FlameIcon, UtensilsIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  calories: number;
  diet: string;
  allergies: string;
  budget: string;
  onGenerate: () => void;
};

/** No plan yet: Diet-pillar bento summary of profile inputs and one clear CTA. */
export default function DietEmpty({ calories, diet, allergies, budget, onGenerate }: Props) {
  const { color, scheme } = useColors();
  const router = useRouter();
  const fg = scheme === "dark" ? color("onAccent") : color("onColor");
  const fgMuted = scheme === "dark" ? color("onAccent", 0.78) : color("white", 0.86);
  const badgeBg = scheme === "dark" ? color("onAccent", 0.14) : color("white", 0.2);

  return (
    <View style={styles.wrap}>
      <View style={[styles.heroCard, continuousCurve, { backgroundColor: color("diet") }]}>
        <View style={styles.heroTop}>
          <View style={[styles.iconTile, continuousCurve, { backgroundColor: badgeBg }]}>
            <UtensilsIcon size={18} strokeWidth={2.2} color={fg} />
          </View>
          <Text variant="overline" color={fgMuted} style={styles.overline}>
            Meal planner
          </Text>
          <View style={[styles.kcalPill, { backgroundColor: badgeBg }]}>
            <FlameIcon size={13} color={fg} />
            <Text variant="caption" weight="700" color={fg} numeric>
              {`${calories.toLocaleString()} kcal`}
            </Text>
          </View>
        </View>
        <View style={styles.heroCopy}>
          <Title variant="title1" color={fg}>
            Your personalised meal plan
          </Title>
          <Text variant="subhead" color={fgMuted}>
            Daily meals built around your calorie target, diet, allergies and grocery budget.
          </Text>
        </View>
      </View>

      <ListSection title="Based on your profile">
        <ListRow title="Daily calories" value={`${calories.toLocaleString()} kcal`} />
        <ListRow title="Diet" value={diet} />
        <ListRow title="Allergies" value={allergies} />
        <ListRow title="Grocery budget" value={budget} />
      </ListSection>

      <View style={styles.actions}>
        <Button onPress={onGenerate}>Generate meal plan</Button>
        <Surface padding="md" style={styles.secondaryCard}>
          <View style={styles.secondaryRow}>
            <View style={[styles.secondaryIcon, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
              <ChefHatIcon size={17} color={color("diet")} />
            </View>
            <View style={styles.secondaryBody}>
              <Text variant="headline">Craving a specific dish?</Text>
              <Text variant="caption" tone="textSecondary">
                Generate a budget recipe or import any link
              </Text>
            </View>
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                router.push("/app/(mealPlan)/craving");
              }}
            >
              Open
            </Button>
          </View>
        </Surface>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.lg,
  },
  heroCard: {
    padding: space.lg,
    borderRadius: radius.lg,
    gap: space.md,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  overline: {
    flex: 1,
  },
  kcalPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  heroCopy: {
    gap: space.xs,
  },
  actions: {
    gap: space.md,
  },
  secondaryCard: {
    padding: space.md,
  },
  secondaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  secondaryIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
