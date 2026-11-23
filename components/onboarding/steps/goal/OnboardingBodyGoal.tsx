import React, { useState, useEffect, useMemo, useCallback } from "react";
import { StyleSheet, View, TouchableOpacity } from "react-native";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import getColor from "@/lib/ui/getColor";
import { useOnboardingContext } from "@/context/OnboardingContext";
import estimateBodyFatPercentage from "@/lib/nutrition/estimateBodyFatPercentage";
import {
  type BodyGoal,
  mapBodyGoalToGoal,
  suggestTargetWeight,
  estimateTimelineWeeks,
  getTargetBfRange,
  getDefaultWeeklyRateKg,
  getTargetProportions,
  estimateCurrentProportions,
  type PhysiqueArchetypeKey,
  getBfCategory,
  localizedArchetype,
} from "@/lib/nutrition/bodyGoal";
import { useTranslation } from "@/lib/i18n";
import getAge from "@/lib/utils/getAge";
import {
  ArrowRightIcon,
  Maximize2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CheckIcon,
  FlameIcon,
  ZapIcon,
  HeartIcon,
} from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import BodyFigure from "./BodyFigure";
import PhysiqueInspectionModal from "@/components/body/PhysiqueInspectionModal";
import kgToLbs from "@/lib/units/kgToLbs";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import type { LucideIcon } from "lucide-react-native";

const GOAL_KEYS: BodyGoal[] = ["lean", "fit", "average"];

const GOAL_ICONS: Record<string, LucideIcon> = {
  lean: FlameIcon,
  fit: ZapIcon,
  average: HeartIcon,
};


export default function OnboardingBodyGoal() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const goalLabels: Record<string, string> = {
    lose: t("bodyGoal.planLose"),
    maintain: t("profile.maintenance"),
    gain: t("profile.muscleGain"),
  };
  const [isModalOpen, setIsModalOpen] = useState(false);

  const sex = data.sex ?? "male";
  const age = getAge(new Date(data.birthDate));
  const bfPercent = estimateBodyFatPercentage({
    weight: data.weight,
    height: data.height,
    age,
    sex,
  });

  const currentCategory = getBfCategory(bfPercent, sex).toLowerCase() as PhysiqueArchetypeKey;
  const currentArchetypeInfo = localizedArchetype(currentCategory, "average");

  // Filter out the user's current body fat range from the goal options,
  // since a person already at e.g. 12% BF does not want to see their own current range as a goal
  const availableGoals = useMemo(() => {
    const filtered = GOAL_KEYS.filter((key) => key !== currentCategory);
    return filtered.length > 0 ? filtered : GOAL_KEYS;
  }, [currentCategory]);

  // Default to user's saved goal (if valid) or first available target goal
  const [selectedGoal, setSelectedGoal] = useState<BodyGoal>(() => {
    if (data.bodyGoal && availableGoals.includes(data.bodyGoal as BodyGoal)) {
      return data.bodyGoal as BodyGoal;
    }
    return availableGoals[0];
  });

  const currentProportions = estimateCurrentProportions(
    bfPercent,
    sex,
    data.waist,
    data.hip,
    data.height,
    data.resistanceTrainingExperience
  );

  const handleSelectGoal = useCallback((bodyGoal: BodyGoal) => {
    setSelectedGoal(bodyGoal);
    const goal = mapBodyGoalToGoal(bodyGoal, bfPercent);
    const targetRange = getTargetBfRange(bodyGoal, sex);
    const targetBf = (targetRange.min + targetRange.max) / 2;
    const targetWeight =
      goal === "maintain"
        ? data.weight
        : suggestTargetWeight(data.weight, bfPercent, targetBf);
    const weightChangeRate =
      goal === "lose" ? getDefaultWeeklyRateKg(bodyGoal) : 0;

    setData((prev) => ({
      ...prev,
      bodyGoal,
      goal,
      targetWeight,
      weightChangeRate,
    }));
  }, [bfPercent, data.weight, setData, sex]);

  // Ensure selectedGoal stays valid when availableGoals changes
  useEffect(() => {
    if (!availableGoals.includes(selectedGoal)) {
      handleSelectGoal(availableGoals[0]);
    }
  }, [availableGoals, selectedGoal, handleSelectGoal]);

  // Ensure initial goal data is synced into onboarding context
  useEffect(() => {
    if (!data.bodyGoal || !data.goal) {
      handleSelectGoal(selectedGoal);
    }
  }, [data.bodyGoal, data.goal, handleSelectGoal, selectedGoal]);

  // Cycle goals using left / right buttons
  const currentIndex = availableGoals.indexOf(selectedGoal);
  const handlePrevGoal = () => {
    const safeIdx = currentIndex >= 0 ? currentIndex : 0;
    const nextIdx = (safeIdx - 1 + availableGoals.length) % availableGoals.length;
    handleSelectGoal(availableGoals[nextIdx]);
  };
  const handleNextGoal = () => {
    const safeIdx = currentIndex >= 0 ? currentIndex : 0;
    const nextIdx = (safeIdx + 1) % availableGoals.length;
    handleSelectGoal(availableGoals[nextIdx]);
  };

  const targetRange = getTargetBfRange(selectedGoal, sex);
  const targetBf = (targetRange.min + targetRange.max) / 2;
  const targetProportions = getTargetProportions(selectedGoal);
  const targetArchetypeKey = selectedGoal as PhysiqueArchetypeKey;
  const targetArchetypeInfo = localizedArchetype(targetArchetypeKey, "fit");

  const timeline = buildTimeline(t, selectedGoal, data.weight, bfPercent, sex);

  const isMetric = data.measurementSystem !== "imperial";
  const targetWeight =
    // Profiles saved before this field existed may lack it.
    (data.targetWeight as number | undefined) ?? suggestTargetWeight(data.weight, bfPercent, targetBf);
  const weightDelta = Math.round((targetWeight - data.weight) * 10) / 10;

  const currentWeightStr = isMetric
    ? `${data.weight} kg`
    : `${Math.round(kgToLbs(data.weight))} lbs`;

  const targetWeightStr = isMetric
    ? `${targetWeight} kg`
    : `${Math.round(kgToLbs(targetWeight))} lbs`;

  let weightDeltaStr = "0 kg";
  if (isMetric) {
    weightDeltaStr =
      weightDelta > 0
        ? `+${weightDelta} kg`
        : weightDelta < 0
        ? `${weightDelta} kg`
        : "0 kg";
  } else {
    const curLbs = Math.round(kgToLbs(data.weight));
    const tgtLbs = Math.round(kgToLbs(targetWeight));
    const deltaLbs = tgtLbs - curLbs;
    weightDeltaStr =
      deltaLbs > 0
        ? `+${deltaLbs} lbs`
        : deltaLbs < 0
        ? `${deltaLbs} lbs`
        : "0 lbs";
  }

  return (
    <OnboardingStep title={t("bodyGoal.title")}>
      <View style={styles.container}>
        {/* Main Side-by-Side Visual Card */}
        <View style={styles.cardContainer}>
          {/* Header row: Left status badge | Timeline badge | Right switcher */}
          <View style={styles.cardHeader}>
            <View style={styles.figureBadgeLeft}>
              <Text size="10" weight="700" color={getColor("mutedForeground")}>
                {t("bodyGoal.asYouAre").toUpperCase()}
              </Text>
            </View>

            {(
              <View style={styles.timelineBadge}>
                <Text size="10" weight="700" color={getColor("primary")}>
                  {timeline.label} • {data.goal ? goalLabels[data.goal] ?? "" : ""}
                </Text>
              </View>
            )}

            <View style={styles.goalNavHeader}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("bodyGoal.prevGoal")}
                style={styles.chevronButton}
                onPress={handlePrevGoal}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <ChevronLeftIcon size={12} color={getColor("primary")} />
              </TouchableOpacity>

              <View style={styles.figureBadgeRight}>
                <Text size="10" weight="700" color={getColor("primary")}>
                  {targetArchetypeInfo.label.toUpperCase()}
                </Text>
              </View>

              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("bodyGoal.nextGoal")}
                style={styles.chevronButton}
                onPress={handleNextGoal}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <ChevronRightIcon size={12} color={getColor("primary")} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Side-by-Side Figures Row */}
          <View style={styles.figuresRow}>
            {/* Left Side: Current Status */}
            <TouchableOpacity
              style={styles.figureCard}
              activeOpacity={0.88}
              onPress={() => { setIsModalOpen(true); }}
            >
              <BodyFigure
                sex={sex}
                bodyFatPercent={bfPercent}
                trainingExperience={data.resistanceTrainingExperience}
                width={95}
                height={145}
              />

              <View style={styles.figureFooter}>
                <Title size="12" style={styles.figureTitle}>
                  {currentArchetypeInfo.label.toUpperCase()} ({sex === "female" ? currentArchetypeInfo.bfRangeFemale : currentArchetypeInfo.bfRangeMale})
                </Title>
                <Text size="10" color={getColor("mutedForeground")}>
                  {t("bodyGoal.bf", { value: bfPercent.toFixed(0) })} • {currentWeightStr}
                </Text>
              </View>
            </TouchableOpacity>

            {/* Middle: Progression Arrow */}
            <View style={styles.middleBridge}>
              <ArrowRightIcon
                size={18}
                color={getColor("primary")}
                strokeWidth={2.5}
              />
            </View>

            {/* Right Side: Interactive Goal Switcher */}
            <TouchableOpacity
              style={[styles.figureCard, styles.figureCardGoal]}
              activeOpacity={0.88}
              onPress={handleNextGoal}
            >
              <BodyFigure
                sex={sex}
                goal={selectedGoal}
                bodyFatPercent={targetBf}
                trainingExperience={data.resistanceTrainingExperience}
                width={95}
                height={145}
              />

              <View style={styles.figureFooter}>
                <Title size="12" style={[styles.figureTitle, { color: getColor("primary") }]}>
                  {t("bodyGoal.bodyFat", { value: targetBf.toFixed(0) }).toUpperCase()}
                </Title>
                <Text size="10" color={getColor("mutedForeground")}>
                  {t("bodyGoal.target", { value: targetWeightStr })} ({weightDeltaStr})
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* Goal Selector Switcher Chips */}
        <View style={styles.chipRow}>
          {availableGoals.map((key) => {
            const isSelected = selectedGoal === key;
            const info = localizedArchetype(key, "fit");
            const IconComp = GOAL_ICONS[key] ?? FlameIcon;
            const bfRange =
              sex === "female" ? info.bfRangeFemale : info.bfRangeMale;

            return (
              <TouchableOpacity
                key={key}
                style={[styles.goalChip, isSelected && styles.goalChipSelected]}
                onPress={() => {
                  handleSelectGoal(key);
                }}
                activeOpacity={0.8}
              >
                <View style={styles.chipTopRow}>
                  <IconComp
                    size={12}
                    color={
                      isSelected
                        ? getColor("primary")
                        : getColor("mutedForeground")
                    }
                  />
                  <Text
                    size="12"
                    weight={isSelected ? "700" : "500"}
                    color={
                      isSelected
                        ? getColor("primary")
                        : getColor("foreground")
                    }
                  >
                    {info.label}
                  </Text>
                  {isSelected && (
                    <CheckIcon size={11} color={getColor("primary")} />
                  )}
                </View>
                <Text
                  size="10"
                  color={
                    isSelected
                      ? getColor("primary")
                      : getColor("mutedForeground")
                  }
                >
                  {t("bodyGoal.bf", { value: bfRange })}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Selected Goal Details Breakdown (Pros & Cons) */}
        <View style={styles.detailsCard}>
          <View style={styles.detailsHeader}>
            <View style={styles.detailsBadge}>
              <Text size="10" weight="700" color={getColor("primary")}>
                {targetArchetypeInfo.label.toUpperCase()}
              </Text>
            </View>
            <Text
              size="12"
              color={getColor("mutedForeground")}
              style={styles.appearanceText}
              numberOfLines={1}
            >
              {targetArchetypeInfo.appearance}
            </Text>
            <TouchableOpacity
              style={styles.expandButton}
              onPress={() => { setIsModalOpen(true); }}
              activeOpacity={0.7}
            >
              <Maximize2Icon size={11} color={getColor("primary")} />
              <Text size="10" weight="600" color={getColor("primary")}>
                {t("bodyGoal.inspect3d")}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.prosConsRow}>
            {/* Pros Column */}
            <View style={styles.prosCol}>
              <Text size="10" weight="700" color={getColor("success")} style={styles.prosConsHeader}>
                {t("bodyGoal.pros").toUpperCase()}
              </Text>
              {targetArchetypeInfo.pros.slice(0, 2).map((pro, i) => (
                <Text key={i} size="10" color={getColor("foreground")} numberOfLines={1}>
                  ✓ {pro}
                </Text>
              ))}
            </View>

            {/* Cons Column */}
            <View style={styles.consCol}>
              <Text size="10" weight="700" color={getColor("danger")} style={styles.prosConsHeader}>
                {t("bodyGoal.cons").toUpperCase()}
              </Text>
              {targetArchetypeInfo.cons.slice(0, 2).map((con, i) => (
                <Text key={i} size="10" color={getColor("mutedForeground")} numberOfLines={1}>
                  ✕ {con}
                </Text>
              ))}
            </View>
          </View>
        </View>

        {/* 3D Physique Inspection Modal */}
        <PhysiqueInspectionModal
          visible={isModalOpen}
          onClose={() => { setIsModalOpen(false); }}
          sex={sex}
          currentGoal={selectedGoal}
          currentBf={bfPercent}
          targetBf={targetBf}
          currentProportions={currentProportions}
          targetProportions={targetProportions}
          targetWeight={targetWeight}
          currentWeight={data.weight}
          resistanceTrainingExperience={data.resistanceTrainingExperience}
          age={age}
          height={data.height}
          waist={data.waist}
          hip={data.hip}
          neck={data.neck}
          measurementSystem={data.measurementSystem}
        />
      </View>
    </OnboardingStep>
  );
}

function buildTimeline(
  t: ReturnType<typeof useTranslation>["t"],
  bodyGoal: BodyGoal,
  currentWeight: number,
  currentBfPercent: number,
  sex?: "male" | "female"
) {
  const targetRange = getTargetBfRange(bodyGoal, sex);
  const targetBf = (targetRange.min + targetRange.max) / 2;
  const weeklyRate = getDefaultWeeklyRateKg(bodyGoal);
  const weeks = estimateTimelineWeeks(
    currentWeight,
    currentBfPercent,
    targetBf,
    weeklyRate
  );

  if (weeks <= 2) return { label: t("bodyGoal.almostThere") };
  const months = Math.round(weeks / 4.3);
  if (months <= 1) return { label: t("bodyGoal.about4Weeks") };
  return { label: t("bodyGoal.aboutMonths", { count: months }) };
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    gap: 8,
    flex: 1,
    justifyContent: "space-between",
  },
  cardContainer: {
    backgroundColor: getColor("muted"),
    borderRadius: 20,
    padding: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: getColor("white", 0.06),
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  expandButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: getColor("accent", 0.12),
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  figuresRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  figureCard: {
    flex: 1,
    alignItems: "center",
    backgroundColor: getColor("black", 0.14),
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 2,
    gap: 2,
  },
  figureCardGoal: {
    borderColor: getColor("accent", 0.4),
    borderWidth: 1.5,
    backgroundColor: getColor("accent", 0.06),
  },
  figureBadgeLeft: {
    backgroundColor: getColor("white", 0.08),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  goalNavHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  chevronButton: {
    backgroundColor: getColor("accent", 0.18),
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  figureBadgeRight: {
    backgroundColor: getColor("accent", 0.2),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  middleBridge: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    maxWidth: 36,
  },
  timelineBadge: {
    backgroundColor: getColor("accent", 0.15),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  figureFooter: {
    alignItems: "center",
    gap: 1,
    marginTop: 2,
  },
  figureTitle: {
    letterSpacing: -0.2,
  },
  chipRow: {
    flexDirection: "row",
    gap: 6,
  },
  goalChip: {
    flex: 1,
    backgroundColor: getColor("muted"),
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 1,
    borderWidth: 1,
    borderColor: getColor("white", 0.06),
  },
  goalChipSelected: {
    borderColor: getColor("primary"),
    backgroundColor: getColor("accent", 0.1),
  },
  chipTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  detailsCard: {
    backgroundColor: getColor("muted"),
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: getColor("white", 0.06),
  },
  detailsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  detailsBadge: {
    backgroundColor: getColor("accent", 0.15),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  appearanceText: {
    flex: 1,
  },
  prosConsRow: {
    flexDirection: "row",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: getColor("white", 0.06),
    paddingTop: 6,
  },
  prosCol: {
    flex: 1,
    gap: 2,
  },
  consCol: {
    flex: 1,
    gap: 2,
  },
  prosConsHeader: {
    marginBottom: 1,
    letterSpacing: 0.5,
  },
});
