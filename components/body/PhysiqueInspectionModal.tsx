import React, { useState } from "react";
import {
  Modal,
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import getColor from "@/lib/ui/getColor";
import estimateMeasurements from "@/lib/body/estimateMeasurements";
import { computeFfmi } from "@/lib/nutrition/bodyProjection";
import StylizedDigitalTwin from "./StylizedDigitalTwin";
import { getLookForFat, type MuscleLevel } from "@/lib/body/assessBody";
import {
  type BodyGoal,
  type BodyProportions,
  localizedArchetype,
} from "@/lib/nutrition/bodyGoal";
import { CheckIcon, XIcon, RulerIcon, ActivityIcon } from "lucide-react-native";
import kgToLbs from "@/lib/units/kgToLbs";
import { getUserLocaleInfo } from "@/lib/units/localization";
import {
  calculateBmi,
  getBmiClassification,
  evaluateWaistRisk,
  evaluateWaistToHeightRatio,
} from "@/lib/units/healthStandards";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import PressableScale from "@/components/ui/PressableScale";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import MedicalDisclaimer from "../ui/MedicalDisclaimer";

type Props = {
  visible: boolean;
  onClose: () => void;
  sex: "male" | "female";
  currentGoal?: BodyGoal;
  currentBf: number;
  targetBf: number;
  currentProportions?: BodyProportions;
  targetProportions?: BodyProportions;
  targetWeight?: number;
  currentWeight?: number;
  /** Muscle on the body today. */
  currentMuscle?: MuscleLevel;
  /** Muscle level aimed for, when it differs from today. */
  targetMuscle?: MuscleLevel;
  resistanceTrainingExperience?:
    | "none"
    | "never"
    | "beginner"
    | "intermediate"
    | "advanced";
  age?: number;
  height?: number;
  waist?: number;
  hip?: number;
  neck?: number;
  country?: string;
  measurementSystem?: "metric" | "imperial";
};

export default function PhysiqueInspectionModal({
  visible,
  onClose,
  sex,
  currentGoal,
  currentBf,
  targetBf,
  targetWeight,
  currentWeight,
  currentMuscle,
  targetMuscle,
  resistanceTrainingExperience = "beginner",
  age,
  height,
  waist,
  hip,
  neck,
  country,
  measurementSystem,
}: Props) {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<"goal" | "current">("goal");
  const [showMeasurements, setShowMeasurements] = useState(true);

  const isGoal = activeTab === "goal";
  const heightCm = height ? Math.round(height * (height < 3 ? 100 : 1)) : 175;
  const isImperial =
    (measurementSystem ?? getUserLocaleInfo().measurementSystem) === "imperial";

  const currentCategory = getLookForFat(sex, currentBf);
  const targetCategory =
    currentGoal === "ultra_lean"
      ? "ultra_lean"
      : currentGoal === "lean" || currentGoal === "slim"
      ? "lean"
      : currentGoal === "fit" || currentGoal === "athletic" || currentGoal === "bulky"
      ? "fit"
      : currentGoal === "average" || currentGoal === "curvy"
      ? "average"
      : getLookForFat(sex, targetBf);

  const activeArchetypeKey = isGoal ? targetCategory : currentCategory;
  const archetypeInfo = localizedArchetype(activeArchetypeKey, "fit");

  const activeWeightKg =
    isGoal && targetWeight ? targetWeight : (currentWeight ?? 75);
  const currentBmi = calculateBmi(activeWeightKg, heightCm);
  const bmiClassification = getBmiClassification(currentBmi, {
    countryCode: country,
  });

  const heightM = heightCm / 100;
  const measure = (kg: number, fat: number) =>
    estimateMeasurements(sex, heightM, fat, computeFfmi(kg, fat, heightM));
  const now = measure(currentWeight ?? 75, currentBf);
  const shown = measure(activeWeightKg, isGoal ? targetBf : currentBf);
  // A tape measurement beats the estimate; a goal keeps the same difference.
  const activeWaistCm = Math.round((waist ?? now.waist) + shown.waist - now.waist);
  const waistRisk = waist ? evaluateWaistRisk(activeWaistCm, sex, country) : null;
  const whtr = waist ? evaluateWaistToHeightRatio(activeWaistCm, heightCm) : null;

  return (
    <Modal
      visible={visible}
      animationType={Platform.OS === "android" ? "fade" : "slide"}
      transparent={true}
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
              <Title variant="headline" weight="400" style={styles.titleText}>
                {t("physiqueModal.title")}
              </Title>
              <Text variant="caption" color={getColor("textSecondary")}>
                {t("physiqueModal.subtitle")}
              </Text>
            </View>
            <PressableScale
              feedback="light"
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              onPress={onClose}
              style={styles.closeButton}
            >
              <XIcon size={18} color={getColor("text")} />
            </PressableScale>
          </View>

          {/* Mode Switcher Tabs */}
          <View style={styles.tabBar}>
            <PressableScale
              feedback="selection"
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === "goal" }}
              style={[
                styles.tabButton,
                activeTab === "goal" && styles.tabButtonActive,
              ]}
              onPress={() => {
                setActiveTab("goal");
              }}
            >
              <Text variant="caption"
                weight={activeTab === "goal" ? "600" : "400"}
                color={
                  activeTab === "goal"
                    ? getColor("accent")
                    : getColor("textSecondary")
                }
              >
                {t("physiqueModal.targetTab", { value: targetBf.toFixed(0) })}
              </Text>
            </PressableScale>

            <PressableScale
              feedback="selection"
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === "current" }}
              style={[
                styles.tabButton,
                activeTab === "current" && styles.tabButtonActive,
              ]}
              onPress={() => {
                setActiveTab("current");
              }}
            >
              <Text variant="caption"
                weight={activeTab === "current" ? "600" : "400"}
                color={
                  activeTab === "current"
                    ? getColor("text")
                    : getColor("textSecondary")
                }
              >
                {t("physiqueModal.currentTab", { value: currentBf.toFixed(0) })}
              </Text>
            </PressableScale>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Body Visualizer Studio Card */}
            <View style={styles.viewerCard}>
              <StylizedDigitalTwin
                sex={sex}
                goal={isGoal ? currentGoal : undefined}
                bodyFatPercent={isGoal ? targetBf : currentBf}
                trainingExperience={resistanceTrainingExperience}
                muscleLevel={isGoal ? (targetMuscle ?? currentMuscle) : currentMuscle}
                width={windowWidth - 40}
                height={380}
                showMeasurements={showMeasurements}
                showBioCard={true}
                showExperience={!isGoal}
                age={age ?? 24}
                heightCm={heightCm}
                weightKg={
                  isGoal && targetWeight ? targetWeight : (currentWeight ?? 80)
                }
                waistCm={activeWaistCm}
                hipCm={Math.round((hip ?? now.hip) + shown.hip - now.hip)}
                neckCm={Math.round((neck ?? now.neck) + shown.neck - now.neck)}
                animated={true}
                measurementSystem={isImperial ? "imperial" : "metric"}
              />

              {/* Caliper Measurement Toggle */}
              <PressableScale
                feedback="selection"
                accessibilityRole="button"
                accessibilityState={{ selected: showMeasurements }}
                style={[
                  styles.measureToggleBtn,
                  showMeasurements && styles.measureToggleBtnActive,
                ]}
                onPress={() => {
                  setShowMeasurements(!showMeasurements);
                }}
              >
                <RulerIcon
                  size={13}
                  color={getColor("white", showMeasurements ? 1 : 0.7)}
                />
                <Text variant="caption"
                  weight={showMeasurements ? "600" : "400"}
                  color={getColor("white", showMeasurements ? 1 : 0.7)}
                >
                  {t(showMeasurements ? "physiqueModal.measurementsOn" : "physiqueModal.showMeasurements")}
                </Text>
              </PressableScale>
            </View>

            {/* Stats Bar */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text variant="caption" color={getColor("textSecondary")}>
                  {t(isGoal ? "physiqueModal.targetWeight" : "physiqueModal.currentWeight")}
                </Text>
                <Title variant="body" style={styles.statValue}>
                  {(() => {
                    const wt = isGoal && targetWeight ? targetWeight : currentWeight;
                    if (!wt) return "--";
                    return isImperial
                      ? `${Math.round(kgToLbs(wt))} lbs`
                      : `${Math.round(wt)} kg`;
                  })()}
                </Title>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text variant="caption" color={getColor("textSecondary")}>
                  {t("physiqueModal.estBodyFat")}
                </Text>
                <Title variant="body" style={styles.statValue}>
                  {isGoal
                    ? `${targetBf.toFixed(1)}%`
                    : `${currentBf.toFixed(1)}%`}
                </Title>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text variant="caption" color={getColor("textSecondary")}>
                  {t("physiqueModal.archetype")}
                </Text>
                <Title variant="body" style={styles.statValue}>
                  {archetypeInfo.label.toUpperCase()}
                </Title>
              </View>
            </View>

            {/* Population-Specific Health Criteria & Standards Card */}
            <View style={styles.healthStandardsCard}>
              <View style={styles.standardsHeader}>
                <View style={styles.standardsTitleRow}>
                  <ActivityIcon size={15} color={getColor("accent")} />
                  <Text variant="caption" weight="700" color={getColor("text")}>
                    {t("physiqueModal.healthCriteria").toUpperCase()}
                  </Text>
                </View>
                <View style={styles.criteriaTypeBadge}>
                  <Text variant="caption" color={getColor("accent")}>
                    {bmiClassification.criteriaName}
                  </Text>
                </View>
              </View>

              {/* BMI Diagnostics */}
              <View style={styles.metricItem}>
                <View style={styles.metricItemHeader}>
                  <View style={styles.metricLabelRow}>
                    <Text variant="subhead" weight="700">
                      BMI {bmiClassification.bmi}
                    </Text>
                    <View
                      style={[
                        styles.contextualBadge,
                        {
                          backgroundColor:
                            bmiClassification.riskLevel === "standard"
                              ? getColor("success", 0.15)
                              : bmiClassification.riskLevel === "increased"
                              ? getColor("warning", 0.15)
                              : getColor("danger", 0.15),
                        },
                      ]}
                    >
                      <Text variant="caption" weight="700"
                        color={
                          bmiClassification.riskLevel === "standard"
                            ? getColor("success")
                            : bmiClassification.riskLevel === "increased"
                            ? getColor("warning")
                            : getColor("danger")
                        }
                      >
                        {bmiClassification.badgeText}
                      </Text>
                    </View>
                  </View>
                  <Text variant="caption" color={getColor("textSecondary")}>
                    {t("physiqueModal.healthyTarget", { value: bmiClassification.healthyRangeText })}
                  </Text>
                </View>
                <Text variant="caption" color={getColor("textSecondary")}>
                  {bmiClassification.description}
                </Text>
              </View>

              {/* Central Adiposity & Waist Risk (if waist available) */}
              {waistRisk && whtr && (
                <View style={styles.waistMetricItem}>
                  <View style={styles.metricItemHeader}>
                    <View style={styles.metricLabelRow}>
                      <Text variant="subhead" weight="700">
                        {t("physiqueModal.waist", { value: activeWaistCm })}
                      </Text>
                      <View
                        style={[
                          styles.contextualBadge,
                          {
                            backgroundColor:
                              waistRisk.status === "healthy"
                                ? getColor("success", 0.15)
                                : getColor("warning", 0.15),
                          },
                        ]}
                      >
                        <Text variant="caption" weight="700"
                          color={
                            waistRisk.status === "healthy"
                              ? getColor("success")
                              : getColor("warning")
                          }
                        >
                          {waistRisk.badgeText}
                        </Text>
                      </View>
                    </View>
                    <Text variant="caption" color={getColor("textSecondary")}>
                      WHtR: {whtr.ratio} ({whtr.badgeText})
                    </Text>
                  </View>
                  <Text variant="caption" color={getColor("textSecondary")}>
                    {waistRisk.description}
                  </Text>
                </View>
              )}
            </View>

            {/* Archetype Pros & Cons Card */}
            <View style={styles.archetypeCard}>
              <View style={styles.archetypeHeader}>
                <View style={styles.archetypeBadge}>
                  <Text variant="caption" weight="700" color={getColor("accent")}>
                    {t("physiqueModal.archetypeOf", { name: archetypeInfo.label }).toUpperCase()}
                  </Text>
                </View>
                <Text variant="caption" color={getColor("textSecondary")}>
                  {sex === "female"
                    ? archetypeInfo.bfRangeFemale
                    : archetypeInfo.bfRangeMale}{" "}
                  {t("bodyGoal.bfShort")} • {archetypeInfo.appearance}
                </Text>
              </View>

              <View style={styles.prosConsGrid}>
                <View style={styles.prosCol}>
                  <Text variant="caption" weight="700" color={getColor("success")} style={styles.colHeader}>
                    {t("bodyGoal.pros").toUpperCase()}
                  </Text>
                  {archetypeInfo.pros.map((pro, i) => (
                    <View key={i} style={styles.bulletRow}>
                      <CheckIcon size={12} strokeWidth={2.5} color={getColor("success")} />
                      <Text variant="caption" color={getColor("text")} style={styles.bulletText}>
                        {pro}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.consCol}>
                  <Text variant="caption" weight="700" color={getColor("danger")} style={styles.colHeader}>
                    {t("bodyGoal.cons").toUpperCase()}
                  </Text>
                  {archetypeInfo.cons.map((con, i) => (
                    <View key={i} style={styles.bulletRow}>
                      <XIcon size={12} strokeWidth={2.5} color={getColor("danger")} />
                      <Text variant="caption" color={getColor("textSecondary")} style={styles.bulletText}>
                        {con}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
            <MedicalDisclaimer style={{ marginTop: 16 }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: getColor("black", 0.75),
    justifyContent: "flex-end",
  },
  backdropPressable: {
    flex: 1,
  },
  sheetContainer: {
    backgroundColor: getColor("bg"),
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: 22,
    paddingHorizontal: 20,
    gap: 12,
    maxHeight: "94%",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  titleWrapper: {
    flex: 1,
    paddingRight: 12,
  },
  titleText: {
    letterSpacing: -0.3,
  },
  closeButton: {
    minWidth: minTouch,
    minHeight: minTouch,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: getColor("fill"),
    borderRadius: radius.full,
    marginTop: 2,
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: getColor("fill"),
    borderRadius: radius.md,
    padding: space.xs,
    gap: space.xs,
  },
  tabButton: {
    flex: 1,
    minHeight: minTouch,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.sm,
  },
  tabButtonActive: {
    backgroundColor: getColor("bg"),
  },
  viewerCard: {
    backgroundColor: getColor("fill"),
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    position: "relative",
    height: 380,
  },
  measureToggleBtn: {
    position: "absolute",
    bottom: space.md,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: getColor("black", 0.55),
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: getColor("white", 0.12),
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xs,
  },
  bulletText: {
    flex: 1,
  },
  measureToggleBtnActive: {
    borderColor: getColor("accent", 0.4),
  },
  statsRow: {
    flexDirection: "row",
    backgroundColor: getColor("fill"),
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "space-around",
  },
  statBox: {
    alignItems: "center",
    gap: 2,
    flex: 1,
  },
  statValue: {
    letterSpacing: -0.2,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: getColor("textSecondary"),
    opacity: 0.2,
  },
  scrollContent: {
    gap: 12,
    paddingBottom: 8,
  },
  archetypeCard: {
    backgroundColor: getColor("fill"),
    borderRadius: radius.md,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: getColor("white", 0.06),
  },
  archetypeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  archetypeBadge: {
    backgroundColor: getColor("accent", 0.12),
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  prosConsGrid: {
    flexDirection: "row",
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: getColor("white", 0.06),
    paddingTop: 10,
  },
  prosCol: {
    flex: 1,
    gap: 4,
  },
  consCol: {
    flex: 1,
    gap: 4,
  },
  colHeader: {
    marginBottom: 2,
    letterSpacing: 0.5,
  },
  healthStandardsCard: {
    backgroundColor: getColor("fill"),
    borderRadius: radius.md,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: getColor("white", 0.06),
  },
  standardsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  standardsTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  criteriaTypeBadge: {
    backgroundColor: getColor("accent", 0.12),
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  metricItem: {
    gap: 4,
  },
  // Wraps: label, badge and "Healthy Target …" / "WHtR …" didn't fit one
  // line on a 1080x2400 phone and ran off the right edge (ISS-033).
  metricItemHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    rowGap: 4,
    columnGap: 8,
  },
  metricLabelRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    flexShrink: 1,
    gap: 8,
  },
  contextualBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  waistMetricItem: {
    gap: 4,
    borderTopWidth: 1,
    borderTopColor: getColor("white", 0.06),
    paddingTop: 10,
  },
});
