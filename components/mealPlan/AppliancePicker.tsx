import { StyleSheet, View } from "react-native";
import { APPLIANCE_LABELS } from "@/components/mealPlan/planOptions";
import Chip from "@/components/ui/Chip";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import { KITCHEN_APPLIANCES, type KitchenAppliance } from "@/shared/domain";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";

type Props = {
  value: KitchenAppliance[];
  onChange: (appliances: KitchenAppliance[]) => void;
};

/** Chips for the appliances in the user's kitchen; recipes use only what is picked. */
export default function AppliancePicker({ value, onChange }: Props) {
  const hasHob = value.includes("gas_stove") || value.includes("induction");

  const toggle = (appliance: KitchenAppliance) => {
    onChange(toggleInOrder(KITCHEN_APPLIANCES, value, appliance));
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        {KITCHEN_APPLIANCES.map((appliance) => (
          <Chip
            key={appliance}
            label={APPLIANCE_LABELS[appliance]}
            selected={value.includes(appliance)}
            onPress={() => {
              toggle(appliance);
            }}
          />
        ))}
      </View>
      <Text variant="caption" tone="textTertiary">
        {hasHob ? "Pots, kadai, tawa and knives are assumed." : "No gas stove or induction: recipes will use only what you picked, or no-cook dishes."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
});
