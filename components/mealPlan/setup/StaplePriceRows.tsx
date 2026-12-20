import { PencilIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import type { TypedPrices } from "@/lib/mealPlan/planSetup";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { PRICED_STAPLES, type PricedStaple } from "@/shared/domain";
import { formatMoneyWhole } from "@/shared/math";
import type { DietaryPreference } from "@/shared/plans";

const STAPLES: Record<PricedStaple, { label: string; unit: string; typical: number; notFor: DietaryPreference[] }> = {
  milk: { label: "Milk", unit: "litre", typical: 65, notFor: ["vegan"] },
  eggs: { label: "Eggs", unit: "dozen", typical: 90, notFor: ["vegetarian", "vegan", "jain"] },
  paneer: { label: "Paneer", unit: "kg", typical: 450, notFor: ["vegan"] },
  chicken: { label: "Chicken", unit: "kg", typical: 280, notFor: ["vegetarian", "eggetarian", "vegan", "jain"] },
  whey: { label: "Whey protein", unit: "kg", typical: 2200, notFor: ["vegan"] },
};

type Props = {
  prices: TypedPrices;
  currencySymbol: string;
  diet: DietaryPreference;
  onChange: (prices: TypedPrices) => void;
};

/** What staples cost nearby. Tapping a row turns it into a field. */
export default function StaplePriceRows({ prices, currencySymbol, diet, onChange }: Props) {
  const { color } = useColors();
  const [editing, setEditing] = useState<PricedStaple | null>(null);

  return (
    <ListSection>
      {PRICED_STAPLES.filter((key) => !STAPLES[key].notFor.includes(diet)).map((key) => {
        const { label, unit, typical } = STAPLES[key];
        if (editing === key) {
          return (
            <View key={key} style={styles.edit}>
              <TextInput
                autoFocus
                label={`${label}, ${currencySymbol} a ${unit}`}
                value={prices[key] ?? ""}
                placeholder={String(typical)}
                keyboardType="number-pad"
                returnKeyType="done"
                containerStyle={styles.field}
                onChangeText={(text) => {
                  onChange({ ...prices, [key]: text });
                }}
                onBlur={() => {
                  setEditing((now) => (now === key ? null : now));
                }}
              />
            </View>
          );
        }
        const typed = Number(prices[key]);
        return (
          <ListRow
            key={key}
            title={label}
            trailing={
              <View style={styles.price}>
                <Text variant="subhead" tone="textSecondary">
                  {`${formatMoneyWhole(currencySymbol, typed > 0 ? typed : typical)} a ${unit}`}
                </Text>
                <PencilIcon size={16} color={color("textSecondary")} />
              </View>
            }
            onPress={() => {
              setEditing(key);
            }}
          />
        );
      })}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  edit: { padding: space.md },
  field: { width: "100%" },
  price: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
