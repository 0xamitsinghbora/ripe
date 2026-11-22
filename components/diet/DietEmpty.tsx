import { StyleSheet, View } from "react-native";
import { ScanBarcodeIcon, SparklesIcon, UtensilsIcon } from "lucide-react-native";
import Button from "../ui/Button";
import ListRow from "../ui/ListRow";
import ListSection from "../ui/ListSection";
import Text from "../ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  calories: number;
  diet: string;
  allergies: string;
  budget: string;
  onGenerate: () => void;
  onScan: () => void;
};

/** No plan yet: what the plan will be based on, and one clear CTA. */
export default function DietEmpty({ calories, diet, allergies, budget, onGenerate, onScan }: Props) {
  const { color } = useColors();
  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <View style={[styles.icon, { backgroundColor: color("fill") }]}>
          <UtensilsIcon size={30} strokeWidth={1.75} color={color("text")} />
        </View>
        <Text variant="title2" style={styles.center}>
          Your personalized meal plan
        </Text>
        <Text variant="subhead" tone="textSecondary" style={styles.center}>
          Daily meals built around your calorie target, diet, allergies and grocery budget.
        </Text>
      </View>

      <ListSection title="Based on your profile">
        <ListRow title="Daily calories" value={`${calories.toLocaleString()} kcal`} />
        <ListRow title="Diet" value={diet} />
        <ListRow title="Allergies" value={allergies} />
        <ListRow title="Grocery budget" value={budget} />
      </ListSection>

      <View style={styles.actions}>
        <Button onPress={onGenerate}>
          <View style={styles.inline}>
            <SparklesIcon size={18} color={color("onAccent")} />
            <Text variant="headline" tone="onAccent">
              Generate meal plan
            </Text>
          </View>
        </Button>
        <Button variant="secondary" onPress={onScan}>
          <View style={styles.inline}>
            <ScanBarcodeIcon size={18} color={color("text")} />
            <Text variant="headline">Scan a barcode</Text>
          </View>
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.xl,
  },
  hero: {
    alignItems: "center",
    gap: space.sm,
    paddingTop: space.lg,
  },
  icon: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.sm,
  },
  center: {
    textAlign: "center",
  },
  actions: {
    gap: space.sm,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
});
