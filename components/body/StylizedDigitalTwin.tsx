import React, { useEffect, useRef } from "react";
import {
  View,
  StyleSheet,
  Image,
  Animated,
  Easing,
  type ImageSourcePropType,
} from "react-native";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import type { BodyGoal } from "@/lib/nutrition/bodyGoal";
import inToFtIn from "@/lib/units/inToFtIn";
import mToIn from "@/lib/units/mToIn";
import kgToLbs from "@/lib/units/kgToLbs";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

type Img = ImageSourcePropType;

export const DIGITAL_TWIN_ASSETS = {
  male: {
    lean: {
      beginner: require("@/assets/images/digital_twin/male_lean_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/male_lean_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/male_lean_advanced.jpg") as Img,
    },
    fit: {
      beginner: require("@/assets/images/digital_twin/male_fit_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/male_fit_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/male_fit_advanced.jpg") as Img,
    },
    average: {
      beginner: require("@/assets/images/digital_twin/male_average_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/male_average_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/male_average_advanced.jpg") as Img,
    },
    obese: {
      beginner: require("@/assets/images/digital_twin/male_obese_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/male_obese_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/male_obese_advanced.jpg") as Img,
    },
  },
  female: {
    lean: {
      beginner: require("@/assets/images/digital_twin/female_lean_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/female_lean_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/female_lean_advanced.jpg") as Img,
    },
    fit: {
      beginner: require("@/assets/images/digital_twin/female_fit_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/female_fit_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/female_fit_advanced.jpg") as Img,
    },
    average: {
      beginner: require("@/assets/images/digital_twin/female_average_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/female_average_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/female_average_advanced.jpg") as Img,
    },
    obese: {
      beginner: require("@/assets/images/digital_twin/female_obese_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/female_obese_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/female_obese_advanced.jpg") as Img,
    },
  },
};

export type TrainingStage = "beginner" | "intermediate" | "advanced";
export type ArchetypeType = "lean" | "fit" | "average" | "obese";

export function resolveStage(exp?: string): TrainingStage {
  if (exp === "advanced") return "advanced";
  if (exp === "intermediate") return "intermediate";
  return "beginner";
}

export function resolveArchetype(
  sex: "male" | "female",
  bodyFat: number,
  goal?: string
): ArchetypeType {
  if (goal === "lean" || goal === "slim") return "lean";
  if (goal === "fit" || goal === "athletic") return "fit";
  if (goal === "bulky") return "fit";
  if (goal === "average" || goal === "curvy") return "average";
  if (goal === "obese") return "obese";

  // Derive by body fat percentage
  if (sex === "male") {
    if (bodyFat < 15) return "lean";
    if (bodyFat < 20) return "fit";
    if (bodyFat < 25) return "average";
    return "obese";
  } else {
    if (bodyFat < 22) return "lean";
    if (bodyFat < 26) return "fit";
    if (bodyFat < 32) return "average";
    return "obese";
  }
}

export type StylizedTwinProps = {
  sex: "male" | "female";
  bodyFatPercent?: number;
  goal?: BodyGoal;
  trainingExperience?: "none" | "beginner" | "intermediate" | "advanced";
  width?: number;
  height?: number;
  showMeasurements?: boolean;
  showBioCard?: boolean;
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
  trainingExp?: "none" | "beginner" | "intermediate" | "advanced"
) {
  const stage = resolveStage(trainingExp);
  const archetype = resolveArchetype(sex, bodyFat, goal);
  return DIGITAL_TWIN_ASSETS[sex][archetype][stage];
}

export function formatExpLabel(exp?: string): string {
  switch (exp) {
    case "beginner":
    case "none":
      return "0–1 Year";
    case "intermediate":
      return "1–3 Years";
    case "advanced":
      return "3+ Years";
    default:
      return "0–1 Year";
  }
}

export default function StylizedDigitalTwin({
  sex = "male",
  bodyFatPercent = 22,
  goal,
  trainingExperience = "beginner",
  width = 240,
  height = 360,
  showMeasurements = false,
  showBioCard = false,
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
  const isImperial = measurementSystem === "imperial";
  const formatCaliper = (cm: number) =>
    isImperial ? `${Math.round(cm / 2.54)} in` : `${cm} cm`;
  const breathAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const imageSource = getTwinAsset(sex, bodyFatPercent, goal, trainingExperience);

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
          source={imageSource}
          style={[styles.image, { width, height }]}
          resizeMode="contain"
        />
      </Animated.View>

      {/* Measurement Calipers & Callouts (Matching Reference Image) */}
      {showMeasurements && (
        <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
          {/* Neck measurement */}
          <View style={[styles.caliperRow, { top: "18%" }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text size="10" weight="600" color={getColor("white")}>
                {formatCaliper(neckCm)}
              </Text>
            </View>
          </View>

          {/* Chest measurement */}
          <View style={[styles.caliperRow, { top: "27%" }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text size="10" weight="600" color={getColor("white")}>
                Chest: {formatCaliper(estChest)}
              </Text>
            </View>
          </View>

          {/* Waist measurement */}
          <View style={[styles.caliperRow, { top: "43%" }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text size="10" weight="600" color={getColor("white")}>
                Waist: {formatCaliper(waistCm)}
              </Text>
            </View>
          </View>

          {/* Hips measurement */}
          <View style={[styles.caliperRow, { top: "52%" }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text size="10" weight="600" color={getColor("white")}>
                Hips: {formatCaliper(hipCm)}
              </Text>
            </View>
          </View>

          {/* Thighs measurement */}
          <View style={[styles.caliperRow, { top: "64%" }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text size="10" weight="600" color={getColor("white")}>
                Thighs: {formatCaliper(estThigh)}
              </Text>
            </View>
          </View>

          {/* Calves measurement */}
          <View style={[styles.caliperRow, { top: "77%" }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text size="10" weight="600" color={getColor("white")}>
                Calves: {formatCaliper(estCalf)}
              </Text>
            </View>
          </View>

          {/* Ankles measurement */}
          <View style={[styles.caliperRow, { top: "87%" }]}>
            <View style={styles.caliperLine} />
            <View style={styles.measureTag}>
              <Text size="10" weight="600" color={getColor("white")}>
                Ankles: {formatCaliper(estAnkle)}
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
            <Text size="10" weight="700" color={getColor("white")}>
              {formatExpLabel(trainingExperience)} of Resistance Training
            </Text>
            <Text size="10" color={getColor("white", 0.75)}>
              Age: <Text size="10" weight="600" color={getColor("white")}>{age}</Text>
            </Text>
            <Text size="10" color={getColor("white", 0.75)}>
              Height:{" "}
              <Text size="10" weight="600" color={getColor("white")}>
                {isImperial
                  ? (() => {
                      const { feet, inches } = inToFtIn(mToIn(heightCm / 100));
                      return `${feet}'${inches}"`;
                    })()
                  : `${heightCm}cm`}
              </Text>
            </Text>
            <Text size="10" color={getColor("white", 0.75)}>
              Weight:{" "}
              <Text size="10" weight="600" color={getColor("white")}>
                {isImperial
                  ? `${Math.round(kgToLbs(weightKg))} lbs`
                  : `${weightKg}kg`}
              </Text>
            </Text>
            <Text size="10" color={getColor("white", 0.75)}>
              Body Fat: <Text size="10" weight="600" color={getColor("white")}>{bodyFatPercent.toFixed(1)}%</Text>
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
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: getColor("white", 0.25),
    alignSelf: "flex-start",
  },
  bioCardContainer: {
    position: "absolute",
    right: 8,
    top: "22%",
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
    backgroundColor: getColor("black", 0.72),
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: getColor("white", 0.15),
  },
  bioBracketLine: {
    width: 2,
    backgroundColor: getColor("accent", 0.9),
    borderRadius: 1,
  },
  bioContent: {
    gap: 2,
  },
});
