import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { typedNumber, type MealNumbers } from "@/lib/meal/mealNumbers";
import { space } from "@/lib/ui/tokens";

type Props = { value: MealNumbers; onChange: (value: MealNumbers) => void };

/** A meal known by its numbers: the calories alone are enough. */
export default function NumbersForm({ value, onChange }: Props) {
  const field = (key: keyof MealNumbers, label: string, unit: string) => (
    <TextInput
      containerStyle={styles.field}
      label={label}
      placeholder="0"
      suffix={unit}
      inputMode="decimal"
      value={value[key]}
      onChangeText={(text) => {
        onChange({ ...value, [key]: text });
      }}
    />
  );
  return (
    <>
      <Surface padding="lg" style={styles.card}>
        <View style={styles.row}>{field("calories", "Calories", "kcal")}</View>
        <View style={styles.row}>
          {field("protein", "Protein", "g")}
          {field("carbs", "Carbs", "g")}
          {field("fat", "Fat", "g")}
        </View>
        <TextInput
          label="Name (optional)"
          placeholder="e.g. Office canteen thali"
          value={value.name}
          onChangeText={(name) => {
            onChange({ ...value, name });
          }}
        />
        <Text variant="caption" tone="textSecondary">
          {typedNumber(value.calories) === 0
            ? "Calories alone are enough. Leave them blank to work them out from the rest."
            : "That's enough. Protein, carbs and fat are optional."}
        </Text>
      </Surface>
      <Surface padding="lg" style={styles.card}>
        <Text weight="700">More (optional)</Text>
        <View style={styles.row}>
          {field("fiber", "Fibre", "g")}
          {field("sugar", "Sugar", "g")}
        </View>
        <View style={styles.row}>{field("sodium", "Sodium", "mg")}</View>
      </Surface>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  row: { flexDirection: "row", gap: space.sm },
  field: { flex: 1, minWidth: 0 },
});
