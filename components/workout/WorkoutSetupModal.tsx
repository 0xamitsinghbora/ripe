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
import { useTranslation } from "@/lib/i18n";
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
import type { WorkoutEquipment } from "@/shared/domain";
import { normalizeEquipment } from "@/lib/workout/workoutEquipment";
import EquipmentPicker from "./EquipmentPicker";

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
    title: "wsetup.exp.none",
    desc: "wsetup.exp.noneDesc",
  },
  {
    key: "beginner",
    title: "wsetup.exp.beginner",
    desc: "wsetup.exp.beginnerDesc",
  },
  {
    key: "intermediate",
    title: "wsetup.exp.intermediate",
    desc: "wsetup.exp.intermediateDesc",
  },
  {
    key: "advanced",
    title: "wsetup.exp.advanced",
    desc: "wsetup.exp.advancedDesc",
  },
];

const FREQUENCY_OPTIONS: {
  key: WeeklyFrequency;
  title: string;
  desc: string;
}[] = [
  {
    key: "0-2",
    title: "wsetup.freq.low",
    desc: "wsetup.freq.lowDesc",
  },
  {
    key: "3-5",
    title: "wsetup.freq.mid",
    desc: "wsetup.freq.midDesc",
  },
  {
    key: "6+",
    title: "wsetup.freq.high",
    desc: "wsetup.freq.highDesc",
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
    title: "wsetup.focus.hypertrophy",
    desc: "wsetup.focus.hypertrophyDesc",
    Icon: DumbbellIcon,
  },
  {
    key: "strength",
    title: "wsetup.focus.strength",
    desc: "wsetup.focus.strengthDesc",
    Icon: ZapIcon,
  },
  {
    key: "fitness",
    title: "wsetup.focus.fitness",
    desc: "wsetup.focus.fitnessDesc",
    Icon: FlameIcon,
  },
];

export default function WorkoutSetupModal({ visible, onClose }: Props) {
  const getColor = useLegacyColor();
  const { t } = useTranslation();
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

  const [equipment, setEquipment] = useState<WorkoutEquipment[]>(() =>
    normalizeEquipment(data?.workoutEquipment)
  );

  const handleSave = () => {
    if (!data) return;
    const updated: ProfileData = {
      ...data,
      resistanceTrainingExperience: experience,
      weeklyWorkouts: frequency,
      trainingFocus: focus,
      workoutEquipment: equipment,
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
              <Title size="20">{t("wsetup.title")}</Title>
              <Text size="12" color={getColor("mutedForeground")}>
                {t("wsetup.subtitle")}
              </Text>
            </View>
            <TouchableOpacity hitSlop={8} accessibilityRole="button" accessibilityLabel={t("common.close")}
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
                {`1. ${t("wsetup.expHeading").toUpperCase()}`}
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
                          {t(opt.title)}
                        </Text>
                        <Text
                          size="12"
                          color={getColor("mutedForeground")}
                          style={{ marginTop: 2 }}
                        >
                          {t(opt.desc)}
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
                {`2. ${t("wsetup.freqHeading").toUpperCase()}`}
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
                          {t(opt.title)}
                        </Text>
                        <Text
                          size="12"
                          color={getColor("mutedForeground")}
                          style={{ marginTop: 2 }}
                        >
                          {t(opt.desc)}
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
                {`3. ${t("wsetup.focusHeading").toUpperCase()}`}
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
                          {t(opt.title)}
                        </Text>
                        <Text
                          size="12"
                          color={getColor("mutedForeground")}
                          style={{ marginTop: 2 }}
                        >
                          {t(opt.desc)}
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

            {/* Section 4: Equipment */}
            <View style={styles.section}>
              <Text size="14" weight="600" color={getColor("primary")}>
                {`4. ${t("wequip.heading").toUpperCase()}`}
              </Text>
              <EquipmentPicker value={equipment} onChange={setEquipment} />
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
              {t("wsetup.save")}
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
