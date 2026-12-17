import React from "react";
import { StyleSheet, View } from "react-native";
import { Building2Icon, CheckIcon, HouseIcon, PersonStandingIcon, type LucideIcon } from "lucide-react-native";

import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { EQUIP_PRESET_LABELS } from "@/components/workout/workoutOptions";
import type { WorkoutEquipment } from "@/shared/domain";
import {
  EQUIPMENT_PRESETS,
  SELECTABLE_EQUIPMENT,
  matchingPreset,
  normalizeEquipment,
  type EquipmentPreset,
} from "@/lib/workout/workoutEquipment";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const PRESETS: { key: EquipmentPreset; Icon: LucideIcon }[] = [
  { key: "gym", Icon: Building2Icon },
  { key: "home", Icon: HouseIcon },
  { key: "bodyweight", Icon: PersonStandingIcon },
];

const EQUIPMENT_LABELS: Record<WorkoutEquipment, string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbells",
  machine: "Machines",
  cable: "Cables",
  kettlebell: "Kettlebells",
  band: "Bands",
  bodyweight: "Bodyweight",
};

type Props = {
  value: WorkoutEquipment[];
  onChange: (value: WorkoutEquipment[]) => void;
};

/** Quick presets plus a toggle per item; bodyweight is always on. */
export default function EquipmentPicker({ value, onChange }: Props) {
  const { color } = useColors();
  const selected = normalizeEquipment(value);
  const preset = matchingPreset(selected);

  const toggle = (item: WorkoutEquipment) => {
    onChange(normalizeEquipment(selected.includes(item) ? selected.filter((e) => e !== item) : [...selected, item]));
  };

  return (
    <View style={styles.container}>
      <View style={styles.presetRow}>
        {PRESETS.map(({ key, Icon }) => {
          const isSelected = preset === key;
          return (
            <View key={key} style={styles.presetWrap}>
              <PressableScale
                feedback="selection"
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                onPress={() => { onChange(normalizeEquipment(EQUIPMENT_PRESETS[key])); }}
                style={[
                  styles.presetCard,
                  { backgroundColor: color("fill") },
                  isSelected && { borderColor: color("accent"), backgroundColor: color("bg") },
                ]}
              >
                <Icon size={20} color={isSelected ? color("accent") : color("textSecondary")} />
                <Text variant="caption" style={styles.center}>
                  {EQUIP_PRESET_LABELS[key]}
                </Text>
              </PressableScale>
            </View>
          );
        })}
      </View>

      <Text variant="caption" tone="textSecondary">
        Or pick exactly what you have
      </Text>
      <View style={styles.chips}>
        {SELECTABLE_EQUIPMENT.map((item) => {
          const isSelected = selected.includes(item);
          return (
            <PressableScale
              key={item}
              feedback="selection"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected }}
              onPress={() => { toggle(item); }}
              style={[
                styles.chip,
                { backgroundColor: color("fill") },
                isSelected && { borderColor: color("accent"), backgroundColor: color("bg") },
              ]}
            >
              {isSelected && <CheckIcon size={12} strokeWidth={3} color={color("accent")} />}
              <Text variant="caption">
                {EQUIPMENT_LABELS[item]}
              </Text>
            </PressableScale>
          );
        })}
        <View style={[styles.chip, styles.chipLocked, { backgroundColor: color("fill") }]} accessibilityState={{ checked: true, disabled: true }}>
          <CheckIcon size={12} strokeWidth={3} color={color("textSecondary")} />
          <Text variant="caption" tone="textSecondary">
            Bodyweight
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
  presetRow: {
    flexDirection: "row",
    gap: space.sm,
  },
  presetWrap: {
    flex: 1,
  },
  presetCard: {
    flex: 1,
    minHeight: minTouch,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: space.md,
    paddingHorizontal: space.xs,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  center: {
    textAlign: "center",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  chip: {
    minHeight: minTouch,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  chipLocked: {
    opacity: 0.7,
  },
});
