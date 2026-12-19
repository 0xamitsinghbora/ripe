import { CheckIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import Choice from "@/components/ui/Choice";
import Text from "@/components/ui/Text";
import { EQUIP_PRESET_LABELS } from "@/components/workout/workoutOptions";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  EQUIPMENT_PRESETS,
  SELECTABLE_EQUIPMENT,
  matchingPreset,
  normalizeEquipment,
  type EquipmentPreset,
} from "@/lib/workout/workoutEquipment";
import type { WorkoutEquipment } from "@/shared/domain";

const PRESETS: { key: EquipmentPreset; detail: string }[] = [
  { key: "gym", detail: "Machines, racks, cables, free weights" },
  { key: "home", detail: "Dumbbells, a kettlebell, resistance bands" },
  { key: "bodyweight", detail: "Bodyweight only" },
];

const EQUIPMENT_LABELS: Record<(typeof SELECTABLE_EQUIPMENT)[number], string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbells",
  machine: "Machines",
  cable: "Cables",
  kettlebell: "Kettlebell",
  band: "Resistance bands",
};

type Props = {
  value: WorkoutEquipment[];
  onChange: (value: WorkoutEquipment[]) => void;
};

/** Three presets, then a chip per item. With the chips changed, no preset shows as picked. */
export default function EquipmentPicker({ value, onChange }: Props) {
  const { color } = useColors();
  const selected = normalizeEquipment(value);
  const preset = matchingPreset(selected);

  return (
    <View style={styles.container}>
      <View style={styles.presets} accessibilityRole="radiogroup">
        {PRESETS.map(({ key, detail }) => (
          <Choice
            key={key}
            title={EQUIP_PRESET_LABELS[key]}
            subtitle={detail}
            selected={preset === key}
            onPress={() => {
              onChange(normalizeEquipment(EQUIPMENT_PRESETS[key]));
            }}
          />
        ))}
      </View>
      <View style={styles.tune}>
        <Text weight="700" accessibilityRole="header">
          Fine-tune
        </Text>
        <View style={styles.chips}>
          {SELECTABLE_EQUIPMENT.map((item) => {
            const isOn = selected.includes(item);
            return (
              <Chip
                key={item}
                label={EQUIPMENT_LABELS[item]}
                selected={isOn}
                icon={isOn ? <CheckIcon size={14} strokeWidth={3} color={color("onAccent")} /> : null}
                onPress={() => {
                  onChange(normalizeEquipment(isOn ? selected.filter((e) => e !== item) : [...selected, item]));
                }}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space["2xl"] },
  presets: { gap: space.sm },
  tune: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
