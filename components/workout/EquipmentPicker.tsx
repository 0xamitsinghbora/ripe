import React from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Building2Icon, CheckIcon, HouseIcon, PersonStandingIcon, type LucideIcon } from "lucide-react-native";

import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import type { WorkoutEquipment } from "@/shared/domain";
import {
  EQUIPMENT_PRESETS,
  SELECTABLE_EQUIPMENT,
  matchingPreset,
  normalizeEquipment,
  type EquipmentPreset,
} from "@/lib/workout/workoutEquipment";

const PRESETS: { key: EquipmentPreset; Icon: LucideIcon }[] = [
  { key: "gym", Icon: Building2Icon },
  { key: "home", Icon: HouseIcon },
  { key: "bodyweight", Icon: PersonStandingIcon },
];

type Props = {
  value: WorkoutEquipment[];
  onChange: (value: WorkoutEquipment[]) => void;
};

/** Quick presets plus a toggle per item; bodyweight is always on. */
export default function EquipmentPicker({ value, onChange }: Props) {
  const getColor = useLegacyColor();
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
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
            <TouchableOpacity
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              onPress={() => { onChange(normalizeEquipment(EQUIPMENT_PRESETS[key])); }}
              activeOpacity={0.8}
              style={[styles.presetCard, isSelected && styles.presetCardSelected]}
            >
              <Icon size={20} color={isSelected ? getColor("primary") : getColor("mutedForeground")} />
              <Text size="12" weight="600" style={styles.center}>
                {t(`wequip.preset.${key}`)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text size="12" color={getColor("mutedForeground")}>
        {t("wequip.custom")}
      </Text>
      <View style={styles.chips}>
        {SELECTABLE_EQUIPMENT.map((item) => {
          const isSelected = selected.includes(item);
          return (
            <TouchableOpacity
              key={item}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected }}
              onPress={() => { toggle(item); }}
              activeOpacity={0.8}
              style={[styles.chip, isSelected && styles.chipSelected]}
            >
              {isSelected && <CheckIcon size={12} strokeWidth={3} color={getColor("primary")} />}
              <Text size="12" weight="600">
                {t(`wequip.item.${item}`)}
              </Text>
            </TouchableOpacity>
          );
        })}
        <View style={[styles.chip, styles.chipLocked]} accessibilityState={{ checked: true, disabled: true }}>
          <CheckIcon size={12} strokeWidth={3} color={getColor("mutedForeground")} />
          <Text size="12" weight="600" color={getColor("mutedForeground")}>
            {t("wequip.item.bodyweight")}
          </Text>
        </View>
      </View>
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    container: {
      gap: 10,
    },
    presetRow: {
      flexDirection: "row",
      gap: 8,
    },
    presetCard: {
      flex: 1,
      alignItems: "center",
      gap: 6,
      paddingVertical: 14,
      paddingHorizontal: 6,
      borderRadius: 14,
      backgroundColor: getColor("muted"),
      borderWidth: 1.5,
      borderColor: "transparent",
    },
    presetCardSelected: {
      borderColor: getColor("primary"),
      backgroundColor: getColor("background"),
    },
    center: {
      textAlign: "center",
    },
    chips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 999,
      backgroundColor: getColor("muted"),
      borderWidth: 1.5,
      borderColor: "transparent",
    },
    chipSelected: {
      borderColor: getColor("primary"),
      backgroundColor: getColor("background"),
    },
    chipLocked: {
      opacity: 0.7,
    },
  });
