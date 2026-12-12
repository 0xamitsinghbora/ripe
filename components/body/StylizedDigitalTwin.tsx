import { Image, type ImageProps } from "expo-image";
import React, { useEffect, useRef } from "react";
import {
  View,
  StyleSheet,
  Animated,
  Easing,
} from "react-native";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { useTranslation } from "@/lib/i18n";
import { getAvatar } from "@/lib/body/avatars";
import { getExperience, getLookForFat, type MuscleLevel } from "@/lib/body/assessBody";
import { UNDERWEIGHT_BMI } from "@/lib/nutrition/bodyProjection";
import type { BodyGoal, PhysiqueArchetypeKey } from "@/lib/nutrition/bodyGoal";
import inToFtIn from "@/lib/units/inToFtIn";
import mToIn from "@/lib/units/mToIn";
import kgToLbs from "@/lib/units/kgToLbs";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { radius } from "@/lib/ui/tokens";

/** Where each measurement sits on the picture, from the top. */
const CALLOUTS = {
  male: { neck: "19%", chest: "27%", waist: "37%", hips: "44%", thighs: "57%", calves: "72%", ankles: "82%" },
  female: { neck: "25%", chest: "32%", waist: "39%", hips: "47%", thighs: "58%", calves: "73%", ankles: "83%" },
} as const;

export type TrainingStage = MuscleLevel;
export type ArchetypeType = PhysiqueArchetypeKey;

export function resolveStage(exp?: string): TrainingStage {
  return getExperience(exp);
}

export function resolveArchetype(
  sex: "male" | "female",
  bodyFat: number,
  goal?: string
): ArchetypeType {
  if (goal === "ultra_lean") return "ultra_lean";
  if (goal === "lean" || goal === "slim") return "lean";
  if (goal === "fit" || goal === "athletic" || goal === "bulky") return "fit";
  if (goal === "average" || goal === "curvy") return "average";
  if (goal === "obese") return "obese";
  if (goal === "severely_obese") return "severely_obese";

  return getLookForFat(sex, bodyFat);
}

export type StylizedTwinProps = {
  sex: "male" | "female";
  bodyFatPercent?: number;
  goal?: BodyGoal;
  trainingExperience?: "none" | "never" | "beginner" | "intermediate" | "advanced";
  /** Muscle on the body shown; defaults to what the training suggests. */
  muscleLevel?: TrainingStage;
  width?: number;
  height?: number;
  showMeasurements?: boolean;
  showBioCard?: boolean;
  /** Off for goal bodies: their muscle is a target, not a training history. */
  showExperience?: boolean;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  waistCm?: number;
  hipCm?: number;
  neckCm?: number;
  animated?: boolean;
  measurementSystem?: "metric" | "imperial";
};

export function getTwinAsset(
  sex: "male" | "female",
  bodyFat = 22,
  goal?: BodyGoal,
  trainingExp?: "none" | "never" | "beginner" | "intermediate" | "advanced",
  bmi?: number
) {
  const stage = resolveStage(trainingExp);
  const archetype = resolveArchetype(sex, bodyFat, goal);
  const isThin =
    bmi !== undefined &&
    bmi < UNDERWEIGHT_BMI &&
    archetype !== "average" &&
    archetype !== "obese" &&
    archetype !== "severely_obese";
  return getAvatar(sex, isThin ? "ultra_lean" : archetype, isThin ? "never" : stage).source;
}

export default function StylizedDigitalTwin({
  sex = "male",
  bodyFatPercent = 22,
  goal,
  trainingExperience = "beginner",
  muscleLevel,
  width = 240,
  height = 360,
  showMeasurements = false,
  showBioCard = false,
  showExperience = true,
  age = 24,
  heightCm = 175,
  weightKg = 80,
  waistCm = 85,
  hipCm = 95,
  neckCm = 39,
  animated = true,
  measurementSystem = "metric",
}: StylizedTwinProps) {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  const at = CALLOUTS[sex];
  const isImperial = measurementSystem === "imperial";
  const formatCaliper = (cm: number) =>
    isImperial ? `${Math.round(cm / 2.54)} in` : `${cm} cm`;
  const breathAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const imageSource = getTwinAsset(
    sex,
    bodyFatPercent,
    goal,
    muscleLevel ?? trainingExperience,
    weightKg / (heightCm / 100) ** 2
  );

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 350,
      useNativeDriver: true,
    }).start();

    if (!animated) return;

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathAnim, {
          toValue: 1.018,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathAnim, {
          toValue: 1.0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [animated, imageSource, breathAnim, fadeAnim]);

  // Derived measurements based on goal/state
  const estChest = Math.round(waistCm * 1.18);
  const estThigh = Math.round(hipCm * 0.62);
  const estCalf = Math.round(estThigh * 0.62);
  const estAnkle = Math.round(estCalf * 0.58);

  return (
    <View style={[styles.container, { width, height }]}>
      {/* Animated Character Render */}
      <Animated.View
        style={[
          styles.imageWrapper,
          {
            opacity: fadeAnim,
            transform: [{ scale: breathAnim }],
          },
        ]}
      >
        <Image
          source={imageSource as ImageProps["source"]}
          style={[styles.image, { width, height }]}
          contentFit="cover"
          cachePolicy="disk"
          transition={200}
        />
      </Animated.View>

      {/* Measurement Calipers & Callouts (Matching Reference Image) */}
      {showMeasurements && (
        <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
          {/* Neck measurement */}
          <View style={[styles.caliperRow, { top: at.neck }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text variant="caption" color={getColor("white")}>
                {t("twinBody.neck")}: {formatCaliper(neckCm)}
              </Text>
            </View>
          </View>

          {/* Chest measurement */}
          <View style={[styles.caliperRow, { top: at.chest }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text variant="caption" color={getColor("white")}>
                {t("twinBody.chest")}: {formatCaliper(estChest)}
              </Text>
            </View>
          </View>

          {/* Waist measurement */}
          <View style={[styles.caliperRow, { top: at.waist }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text variant="caption" color={getColor("white")}>
                {t("twinBody.waist")}: {formatCaliper(waistCm)}
              </Text>
            </View>
          </View>

          {/* Hips measurement */}
          <View style={[styles.caliperRow, { top: at.hips }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text variant="caption" color={getColor("white")}>
                {t("twinBody.hips")}: {formatCaliper(hipCm)}
              </Text>
            </View>
          </View>

          {/* Thighs measurement */}
          <View style={[styles.caliperRow, { top: at.thighs }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text variant="caption" color={getColor("white")}>
                {t("twinBody.thighs")}: {formatCaliper(estThigh)}
              </Text>
            </View>
          </View>

          {/* Calves measurement */}
          <View style={[styles.caliperRow, { top: at.calves }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text variant="caption" color={getColor("white")}>
                {t("twinBody.calves")}: {formatCaliper(estCalf)}
              </Text>
            </View>
          </View>

          {/* Ankles measurement */}
          <View style={[styles.caliperRow, { top: at.ankles }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text variant="caption" color={getColor("white")}>
                {t("twinBody.ankles")}: {formatCaliper(estAnkle)}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Right-hand Bio Stats Bracket (Matching Reference Image) */}
      {showBioCard && (
        <View style={styles.bioCardContainer} pointerEvents="none">
          <View style={styles.bioBracketLine} />
          <View style={styles.bioContent}>
            {showExperience && (
              <Text variant="caption" weight="700" color={getColor("white")}>
                {t(`twinBody.training.${resolveStage(trainingExperience)}`)}
              </Text>
            )}
            <Text variant="caption" color={getColor("white", 0.75)}>
              {t("twinBody.age")}: <Text variant="caption" color={getColor("white")}>{age}</Text>
            </Text>
            <Text variant="caption" color={getColor("white", 0.75)}>
              {t("twinBody.height")}:{" "}
              <Text variant="caption" color={getColor("white")}>
                {isImperial
                  ? (() => {
                      const { feet, inches } = inToFtIn(mToIn(heightCm / 100));
                      return `${feet}'${inches}"`;
                    })()
                  : `${heightCm}cm`}
              </Text>
            </Text>
            <Text variant="caption" color={getColor("white", 0.75)}>
              {t("twinBody.weight")}:{" "}
              <Text variant="caption" color={getColor("white")}>
                {isImperial
                  ? `${Math.round(kgToLbs(weightKg))} lbs`
                  : `${weightKg}kg`}
              </Text>
            </Text>
            <Text variant="caption" color={getColor("white", 0.75)}>
              {t("twinBody.bodyFat")}: <Text variant="caption" color={getColor("white")}>{bodyFatPercent.toFixed(1)}%</Text>
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    overflow: "hidden",
  },
  imageWrapper: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    width: "100%",
    height: "100%",
    backgroundColor: getColor("fill"),
  },
  caliperRow: {
    position: "absolute",
    left: "6%",
    right: "6%",
    flexDirection: "row",
    alignItems: "center",
  },
  caliperLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: getColor("white", 0.35),
  },
  measureTag: {
    backgroundColor: getColor("black", 0.55),
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: radius.sm,
    borderWidth: 0.5,
    borderColor: getColor("white", 0.25),
    alignSelf: "flex-start",
  },
  bioCardContainer: {
    position: "absolute",
    // Beside the legs, so the torso stays clear.
    right: 8,
    top: "55%",
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
    backgroundColor: getColor("black", 0.72),
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: getColor("white", 0.15),
  },
  bioBracketLine: {
    width: 2,
    backgroundColor: getColor("accent", 0.9),
    borderRadius: radius.full,
  },
  bioContent: {
    maxWidth: 92,
    gap: 2,
  },
});
