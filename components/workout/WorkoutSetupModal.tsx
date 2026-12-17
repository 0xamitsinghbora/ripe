import ModalSheet from "@/components/ui/ModalSheet";
import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { CheckIcon, XIcon } from "lucide-react-native";

import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Button from "@/components/ui/Button";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import useColors from "@/lib/ui/useColors";
import type { LucideIcon } from "lucide-react-native";
import {
  EXPERIENCE_LEVELS,
  TRAINING_FOCUSES,
  WEEKLY_FREQUENCIES,
  WORKOUT_INJURIES,
  type ExperienceLevel,
  type ProfileData,
  type TrainingFocus,
  type WeeklyFrequency,
  type WorkoutEquipment,
  type WorkoutInjury,
} from "@/shared/domain";
import { normalizeEquipment } from "@/lib/workout/workoutEquipment";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";
import EquipmentPicker from "./EquipmentPicker";
import {
  EXPERIENCE_COPY,
  FOCUS_COPY,
  FOCUS_ICONS,
  FREQUENCY_COPY,
  INJURY_COPY,
} from "./workoutOptions";
import { radius, space } from "@/lib/ui/tokens";

type Props = {
  visible: boolean;
  onClose: () => void;
};


export default function WorkoutSetupModal({ visible, onClose }: Props) {
  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  const profile = useProfile();
  const data = profile.data;

  const [experience, setExperience] = useState<ExperienceLevel>(
    (data?.resistanceTrainingExperience) ??
      "beginner",
  );
  const [frequency, setFrequency] = useState<WeeklyFrequency>(
    data?.weeklyWorkouts ?? "3-5",
  );
  const [focus, setFocus] = useState<TrainingFocus>(
    data?.trainingFocus ?? "hypertrophy",
  );

  const [equipment, setEquipment] = useState<WorkoutEquipment[]>(() =>
    normalizeEquipment(data?.workoutEquipment),
  );
  const [injuries, setInjuries] = useState<WorkoutInjury[]>(
    () => data?.injuries ?? [],
  );

  const handleSave = () => {
    if (!data) return;
    const updated: ProfileData = {
      ...data,
      resistanceTrainingExperience: experience,
      weeklyWorkouts: frequency,
      trainingFocus: focus,
      workoutEquipment: equipment,
      injuries,
    };
    updateProfileData(updated);
    onClose();
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      style={styles.sheetContainer}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.titleWrapper}>
          <Title variant="headline" weight="400">
            Workout profile & goals
          </Title>
          <Text variant="caption" color={color("textSecondary")}>
            Personalise your training volume, lifts & recommendations
          </Text>
        </View>
        <PressableScale
          feedback="light"
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={styles.closeButton}
        >
          <XIcon size={18} color={color("text")} />
        </PressableScale>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <Text variant="headline">Lifting experience</Text>
          <View style={styles.optionsList}>
            {EXPERIENCE_LEVELS.map((key) => (
              <OptionCard key={key} copy={EXPERIENCE_COPY[key]} selected={experience === key} onPress={() => { setExperience(key); }} styles={styles} />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="headline">Weekly workout days</Text>
          <View style={styles.optionsList}>
            {WEEKLY_FREQUENCIES.map((key) => (
              <OptionCard key={key} copy={FREQUENCY_COPY[key]} selected={frequency === key} onPress={() => { setFrequency(key); }} styles={styles} />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="headline">Primary training focus</Text>
          <View style={styles.optionsList}>
            {TRAINING_FOCUSES.map((key) => (
              <OptionCard key={key} copy={FOCUS_COPY[key]} Icon={FOCUS_ICONS[key]} selected={focus === key} onPress={() => { setFocus(key); }} styles={styles} />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="headline">Available equipment</Text>
          <EquipmentPicker value={equipment} onChange={setEquipment} />
        </View>

        <View style={styles.section}>
          <Text variant="subhead" weight="600" color={color("accent")}>
            Joint & injury care
          </Text>
          <View style={styles.optionsList}>
            {WORKOUT_INJURIES.map((inj) => (
              <OptionCard
                key={inj}
                copy={INJURY_COPY[inj]}
                selected={injuries.includes(inj)}
                multiple
                onPress={() => {
                  setInjuries((prev) => toggleInOrder(WORKOUT_INJURIES, prev, inj));
                }}
                styles={styles}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Footer Save Button */}
      <View style={styles.footer}>
        <Button
          variant="primary"
          size="lg"
          style={styles.saveButton}
          onPress={handleSave}
        >
          Save workout profile
        </Button>
      </View>
    </ModalSheet>
  );
}

type Styles = ReturnType<typeof makeStyles>;

/** One choice: label and description, an optional icon, and a check when selected. */
function OptionCard({
  copy,
  Icon,
  selected,
  multiple = false,
  onPress,
  styles,
}: {
  copy: { label: string; desc: string };
  Icon?: LucideIcon;
  selected: boolean;
  multiple?: boolean;
  onPress: () => void;
  styles: Styles;
}) {
  const { color } = useColors();
  return (
    <PressableScale
      feedback="selection"
      scaleTo={0.985}
      accessibilityRole={multiple ? "checkbox" : "radio"}
      accessibilityState={multiple ? { checked: selected } : { selected }}
      onPress={onPress}
      style={[styles.optionCard, selected && styles.optionCardSelected]}
    >
      {Icon ? (
        <View style={[styles.focusIconCircle, selected && styles.focusIconCircleSelected]}>
          <Icon size={18} color={selected ? color("accent") : color("textSecondary")} />
        </View>
      ) : null}
      <View style={styles.optionText}>
        <Text variant="subhead" weight="600">
          {copy.label}
        </Text>
        <Text variant="caption" color={color("textSecondary")} style={styles.optionDesc}>
          {copy.desc}
        </Text>
      </View>
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected && <CheckIcon size={12} color={color("onAccent")} strokeWidth={3} />}
      </View>
    </PressableScale>
  );
}

const makeStyles = (color: ReturnType<typeof useColors>["color"]) =>
  StyleSheet.create({
    // The header and scroll content pad themselves.
    sheetContainer: {
      paddingHorizontal: 0,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: color("border"),
    },
    titleWrapper: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    closeButton: {
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: color("fill"),
      alignItems: "center",
      justifyContent: "center",
      marginLeft: space.md,
    },
    scroll: {
      flexGrow: 0,
    },
    scrollContent: {
      paddingHorizontal: 20,
      paddingVertical: space.lg,
      gap: 20,
    },
    section: {
      gap: 10,
    },
    optionsList: {
      gap: space.sm,
    },
    optionCard: {
      flexDirection: "row",
      alignItems: "center",
      padding: 14,
      borderRadius: radius.md,
      backgroundColor: color("fill"),
      borderWidth: 1.5,
      borderColor: "transparent",
      gap: space.md,
    },
    optionText: {
      flex: 1,
      minWidth: 0,
    },
    optionDesc: {
      marginTop: 2,
    },
    optionCardSelected: {
      borderColor: color("accent"),
      backgroundColor: color("accentSoft"),
    },
    focusIconCircle: {
      width: 36,
      height: 36,
      borderRadius: radius.full,
      backgroundColor: color("bg"),
      alignItems: "center",
      justifyContent: "center",
    },
    focusIconCircleSelected: {
      backgroundColor: color("fill", 0.3),
    },
    radio: {
      width: 20,
      height: 20,
      borderRadius: radius.full,
      borderWidth: 1.5,
      borderColor: color("textSecondary", 0.5),
      alignItems: "center",
      justifyContent: "center",
    },
    radioSelected: {
      borderColor: color("accent"),
      backgroundColor: color("accent"),
    },
    footer: {
      paddingHorizontal: 20,
      paddingTop: space.md,
    },
    saveButton: {
      width: "100%",
    },
  });
