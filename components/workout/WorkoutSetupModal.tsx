import React, { useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CheckIcon,
  DumbbellIcon,
  FlameIcon,
  XIcon,
  ZapIcon,
} from "lucide-react-native";

import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Button from "@/components/ui/Button";
import getColor from "@/lib/ui/getColor";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import type { ProfileData } from "@/lib/db/types";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import type { LucideIcon } from "lucide-react-native";

type Props = {
  visible: boolean;
  onClose: () => void;
};

type ExperienceLevel = "none" | "beginner" | "intermediate" | "advanced";
type WeeklyFrequency = "0-2" | "3-5" | "6+";
type TrainingFocus = "hypertrophy" | "strength" | "fitness";

const EXPERIENCE_OPTIONS: {
  key: ExperienceLevel;
  title: string;
  desc: string;
}[] = [
  {
    key: "none",
    title: "No Experience",
    desc: "Brand new to resistance training and weightlifting",
  },
  {
    key: "beginner",
    title: "Beginner",
    desc: "Under 1 year of consistent gym or home training",
  },
  {
    key: "intermediate",
    title: "Intermediate",
    desc: "1 to 3 years of structured lifting & progressive overload",
  },
  {
    key: "advanced",
    title: "Advanced",
    desc: "3+ years of dedicated, heavy strength training",
  },
];

const FREQUENCY_OPTIONS: {
  key: WeeklyFrequency;
  title: string;
  desc: string;
}[] = [
  {
    key: "0-2",
    title: "1 - 2 Days / Week",
    desc: "Light schedule or full-body workouts",
  },
  {
    key: "3-5",
    title: "3 - 4 Days / Week",
    desc: "Balanced split (Upper/Lower or Push/Pull/Legs)",
  },
  {
    key: "6+",
    title: "5+ Days / Week",
    desc: "High volume or dedicated split routine",
  },
];

const FOCUS_OPTIONS: {
  key: TrainingFocus;
  title: string;
  desc: string;
  Icon: LucideIcon;
}[] = [
  {
    key: "hypertrophy",
    title: "Muscle Building",
    desc: "Hypertrophy, aesthetics, and progressive volume",
    Icon: DumbbellIcon,
  },
  {
    key: "strength",
    title: "Strength & Power",
    desc: "Heavy compound lifts and maximum 1RM power",
    Icon: ZapIcon,
  },
  {
    key: "fitness",
    title: "General Fitness",
    desc: "Conditioning, endurance, and overall joint health",
    Icon: FlameIcon,
  },
];

export default function WorkoutSetupModal({ visible, onClose }: Props) {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const data = profile.data;

  const [experience, setExperience] = useState<ExperienceLevel>(
    (data?.resistanceTrainingExperience as ExperienceLevel | undefined) ?? "beginner"
  );
  const [frequency, setFrequency] = useState<WeeklyFrequency>(
    data?.weeklyWorkouts ?? "3-5"
  );
  const [focus, setFocus] = useState<TrainingFocus>(
    data?.trainingFocus ?? "hypertrophy"
  );

  const handleSave = () => {
    if (!data) return;
    const updated: ProfileData = {
      ...data,
      resistanceTrainingExperience: experience,
      weeklyWorkouts: frequency,
      trainingFocus: focus,
    };
    updateProfileData(updated);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType={Platform.OS === "android" ? "fade" : "slide"}
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropPressable} onPress={onClose} />
        <View
          style={[
            styles.sheetContainer,
            { paddingBottom: Math.max(insets.bottom + 16, 24) },
          ]}
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.titleWrapper}>
              <Title size="20">Workout Profile & Goals</Title>
              <Text size="12" color={getColor("mutedForeground")}>
                Personalize your training volume, lifts & recommendations
              </Text>
            </View>
            <TouchableOpacity hitSlop={8} accessibilityRole="button" accessibilityLabel="Close"
              onPress={onClose}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <XIcon size={18} color={getColor("foreground")} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Section 1: Experience */}
            <View style={styles.section}>
              <Text size="14" weight="600" color={getColor("primary")}>
                1. LIFTING EXPERIENCE
              </Text>
              <View style={styles.optionsList}>
                {EXPERIENCE_OPTIONS.map((opt) => {
                  const isSelected = experience === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => { setExperience(opt.key); }}
                      activeOpacity={0.8}
                      style={[
                        styles.optionCard,
                        isSelected && styles.optionCardSelected,
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          size="14"
                          weight="600"
                          color={getColor("foreground")}
                        >
                          {opt.title}
                        </Text>
                        <Text
                          size="12"
                          color={getColor("mutedForeground")}
                          style={{ marginTop: 2 }}
                        >
                          {opt.desc}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.radio,
                          isSelected && styles.radioSelected,
                        ]}
                      >
                        {isSelected && (
                          <CheckIcon
                            size={12}
                            color={getColor("onAccent")}
                            strokeWidth={3}
                          />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Section 2: Frequency */}
            <View style={styles.section}>
              <Text size="14" weight="600" color={getColor("primary")}>
                2. WEEKLY WORKOUT DAYS
              </Text>
              <View style={styles.optionsList}>
                {FREQUENCY_OPTIONS.map((opt) => {
                  const isSelected = frequency === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => { setFrequency(opt.key); }}
                      activeOpacity={0.8}
                      style={[
                        styles.optionCard,
                        isSelected && styles.optionCardSelected,
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text size="14" weight="600">
                          {opt.title}
                        </Text>
                        <Text
                          size="12"
                          color={getColor("mutedForeground")}
                          style={{ marginTop: 2 }}
                        >
                          {opt.desc}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.radio,
                          isSelected && styles.radioSelected,
                        ]}
                      >
                        {isSelected && (
                          <CheckIcon
                            size={12}
                            color={getColor("onAccent")}
                            strokeWidth={3}
                          />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Section 3: Focus */}
            <View style={styles.section}>
              <Text size="14" weight="600" color={getColor("primary")}>
                3. PRIMARY TRAINING FOCUS
              </Text>
              <View style={styles.optionsList}>
                {FOCUS_OPTIONS.map((opt) => {
                  const isSelected = focus === opt.key;
                  const Icon = opt.Icon;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => { setFocus(opt.key); }}
                      activeOpacity={0.8}
                      style={[
                        styles.optionCard,
                        isSelected && styles.optionCardSelected,
                      ]}
                    >
                      <View
                        style={[
                          styles.focusIconCircle,
                          isSelected && styles.focusIconCircleSelected,
                        ]}
                      >
                        <Icon
                          size={18}
                          color={
                            isSelected
                              ? getColor("primary")
                              : getColor("mutedForeground")
                          }
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text size="14" weight="600">
                          {opt.title}
                        </Text>
                        <Text
                          size="12"
                          color={getColor("mutedForeground")}
                          style={{ marginTop: 2 }}
                        >
                          {opt.desc}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.radio,
                          isSelected && styles.radioSelected,
                        ]}
                      >
                        {isSelected && (
                          <CheckIcon
                            size={12}
                            color={getColor("onAccent")}
                            strokeWidth={3}
                          />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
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
              Save Workout Profile
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: getColor("black", 0.7),
    justifyContent: "flex-end",
  },
  backdropPressable: {
    flex: 1,
  },
  sheetContainer: {
    backgroundColor: getColor("background"),
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "88%",
    borderWidth: 1,
    borderColor: getColor("secondary"),
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: getColor("secondary"),
  },
  titleWrapper: {
    flex: 1,
    gap: 2,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: getColor("muted"),
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 20,
  },
  section: {
    gap: 10,
  },
  optionsList: {
    gap: 8,
  },
  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    backgroundColor: getColor("muted"),
    borderWidth: 1.5,
    borderColor: "transparent",
    gap: 12,
  },
  optionCardSelected: {
    borderColor: getColor("primary"),
    backgroundColor: getColor("background"),
  },
  focusIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: getColor("background"),
    alignItems: "center",
    justifyContent: "center",
  },
  focusIconCircleSelected: {
    backgroundColor: getColor("primaryLight", 0.3),
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: getColor("mutedForeground", 0.5),
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: {
    borderColor: getColor("primary"),
    backgroundColor: getColor("primary"),
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  saveButton: {
    width: "100%",
  },
});
