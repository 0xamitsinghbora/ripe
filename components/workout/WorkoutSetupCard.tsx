import React, { useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import {
  DumbbellIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
} from "lucide-react-native";

import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Button from "@/components/ui/Button";
import getColor from "@/lib/ui/getColor";
import { useProfile } from "@/lib/db/hooks";
import WorkoutSetupModal from "./WorkoutSetupModal";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

export default function WorkoutSetupCard() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const profile = useProfile();
  const data = profile.data;
  const [modalVisible, setModalVisible] = useState(false);

  const experience = data?.resistanceTrainingExperience;
  const frequency = data?.weeklyWorkouts;
  const focus = data?.trainingFocus;

  const hasConfigured = Boolean(frequency) || Boolean(focus);

  const expLabel =
    experience === "advanced"
      ? "Advanced"
      : experience === "intermediate"
        ? "Intermediate"
        : experience === "beginner"
          ? "Beginner"
          : "Lifter";

  const freqLabel =
    frequency === "0-2"
      ? "1-2 days/wk"
      : frequency === "3-5"
        ? "3-4 days/wk"
        : frequency === "6+"
          ? "5+ days/wk"
          : "Routine";

  const focusLabel =
    focus === "hypertrophy"
      ? "Muscle Growth"
      : focus === "strength"
        ? "Strength"
        : focus === "fitness"
          ? "General Fitness"
          : "";

  return (
    <>
      {hasConfigured ? (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => { setModalVisible(true); }}
          style={styles.summaryContainer}
        >
          <Surface style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryIconCircle}>
                <DumbbellIcon size={16} color={getColor("primary")} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  size="12"
                  color={getColor("mutedForeground")}
                  weight="600"
                >
                  TRAINING PROFILE
                </Text>
                <Text size="14" weight="600" numberOfLines={1}>
                  {expLabel} • {freqLabel} {focusLabel ? `• ${focusLabel}` : ""}
                </Text>
              </View>
              <View style={styles.editPill}>
                <SlidersHorizontalIcon
                  size={12}
                  color={getColor("foreground")}
                />
                <Text size="12" weight="600">
                  Edit
                </Text>
              </View>
            </View>
          </Surface>
        </TouchableOpacity>
      ) : (
        <View style={styles.bannerContainer}>
          <Surface style={styles.bannerCard}>
            <View style={styles.bannerContent}>
              <View style={styles.bannerIconCircle}>
                <SparklesIcon size={20} color={getColor("primary")} />
              </View>
              <View style={{ flex: 1 }}>
                <Text size="14" weight="700">
                  Personalize Your Workout Routine
                </Text>
                <Text
                  size="12"
                  color={getColor("mutedForeground")}
                  style={{ marginTop: 2 }}
                >
                  Set your lifting experience & workout days for customized
                  volume.
                </Text>
              </View>
            </View>
            <Button
              variant="primary"
              size="sm"
              style={styles.bannerButton}
              onPress={() => { setModalVisible(true); }}
            >
              Set Up Workout Routine
            </Button>
          </Surface>
        </View>
      )}

      <WorkoutSetupModal
        visible={modalVisible}
        onClose={() => { setModalVisible(false); }}
      />
    </>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  summaryContainer: {
    paddingHorizontal: 0,
    marginBottom: 16,
  },
  summaryCard: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: getColor("muted"),
    borderWidth: 1,
    borderColor: getColor("secondary"),
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  summaryIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: getColor("primaryLight", 0.3),
    alignItems: "center",
    justifyContent: "center",
  },
  editPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: getColor("background"),
  },
  bannerContainer: {
    paddingHorizontal: 0,
    marginBottom: 16,
  },
  bannerCard: {
    padding: 16,
    borderRadius: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: getColor("primary", 0.3),
    backgroundColor: getColor("muted"),
  },
  bannerContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bannerIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: getColor("primaryLight", 0.35),
    alignItems: "center",
    justifyContent: "center",
  },
  bannerButton: {
    width: "100%",
  },
});
