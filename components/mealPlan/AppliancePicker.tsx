import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { KITCHEN_APPLIANCES, type KitchenAppliance } from "@/shared/domain";

type Props = {
  value: KitchenAppliance[];
  onChange: (appliances: KitchenAppliance[]) => void;
};

/** Chips for the appliances in the user's kitchen; recipes use only what is picked. */
export default function AppliancePicker({ value, onChange }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const hasHob = value.includes("gas_stove") || value.includes("induction");

  const toggle = (appliance: KitchenAppliance) => {
    haptic.selection();
    onChange(
      value.includes(appliance)
        ? value.filter((a) => a !== appliance)
        : KITCHEN_APPLIANCES.filter((a) => a === appliance || value.includes(a))
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        {KITCHEN_APPLIANCES.map((appliance) => {
          const isOn = value.includes(appliance);
          return (
            <PressableScale
              key={appliance}
              onPress={() => {
                toggle(appliance);
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isOn }}
              // Unselected: full-strength text on a filled chip, so it reads as
              // "tap to add", not as disabled grey. Selected: solid dark.
              style={[
                styles.chip,
                isOn
                  ? { backgroundColor: color("text"), borderColor: color("text") }
                  : { backgroundColor: color("fill"), borderColor: color("fill") },
              ]}
            >
              <Text variant="subhead" style={[styles.chipText, { color: isOn ? color("bg") : color("text") }]}>
                {t(`kitchen.appliance.${appliance}`)}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      <Text variant="caption" tone="textTertiary">
        {hasHob ? t("kitchen.basicsAssumed") : t("kitchen.noHob")}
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
  // 48dp, like the other chips in the flow.
  chip: {
    minHeight: minTouch,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontWeight: "600",
  },
});
