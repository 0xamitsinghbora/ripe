import React from "react";
import StylizedDigitalTwin from "@/components/body/StylizedDigitalTwin";
import type { BodyGoal, BodyProportions } from "@/lib/nutrition/bodyGoal";
import { TouchableOpacity } from "react-native";

type Props = {
  sex: "male" | "female";
  width?: number;
  height?: number;
  goal?: BodyGoal;
  bodyFatPercent?: number;
  trainingExperience?: "none" | "beginner" | "intermediate" | "advanced";
  onPress?: () => void;
};

/**
 * Animated Stylized Digital Twin
 * Pixar / Disney 3D character aesthetic matching reference studio model.
 */
export default function BodyFigure({
  sex,
  goal,
  bodyFatPercent = 22,
  trainingExperience = "none",
  width = 130,
  height = 250,
  onPress,
}: Props) {
  const content = (
    <StylizedDigitalTwin
      sex={sex}
      goal={goal}
      bodyFatPercent={bodyFatPercent}
      trainingExperience={trainingExperience}
      width={width}
      height={height}
      animated={true}
    />
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.88} onPress={onPress}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}
