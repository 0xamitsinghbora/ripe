import { useWorkoutContext } from "@/context/WorkoutContext";
import { Exercise } from "@/zod/schemas/workout/ExerciseSchema";
import React, { useState } from "react";
import { Dimensions, Platform, StyleSheet, View } from "react-native";
import Animated, {
  SharedValue,
  useAnimatedScrollHandler,
} from "react-native-reanimated";
import { Toast } from "@/components/ui/Toast";
import LogBodyweight from "./LogBodyweight";
import LogLift from "./LogLift";
import uuidv4 from "@/lib/utils/uuidv4";
import SafeArea from "../ui/SafeArea";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";

type Props = {
  onClose: () => void;
  scrollViewRef: React.RefObject<Animated.ScrollView | null>;
  scrollX: SharedValue<number>;
  logLiftTitle?: string;
  logLiftDescription?: string;
  logBodyweightTitle?: string;
  logBodyweightDescription?: string;
  logDate?: Date;
}

export default function LogScreenMain({
  onClose,
  scrollViewRef,
  scrollX,
  logLiftTitle,
  logLiftDescription,
  logBodyweightTitle,
  logBodyweightDescription,
  logDate = new Date(),
}: Props) {
  const { setWorkoutData } = useWorkoutContext();
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);

  const screenWidth = Dimensions.get("screen").width;

  const handleInputFocus = () => { setIsInputFocused(true); };
  const handleInputBlur = () => { setIsInputFocused(false); };
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const weightUnit = isImperial ? "lbs" : "kg";

  const handleLogLift = ({
    exercise,
    weight,
    reps,
  }: {
    exercise: Exercise;
    weight: number;
    reps: number;
  }) => {
    setWorkoutData((prev) => ({
      ...prev,
      liftLogs: [
        ...prev.liftLogs,
        { id: uuidv4(), date: logDate, exercise, weight, reps },
      ],
    }));

    Toast.show({
      text: `${exercise.name}: ${weight}${weightUnit} x ${Math.floor(reps)}`,
      variant: "success",
    });
  };

  const handleLogBodyweight = ({ bodyweight }: { bodyweight: number }) => {
    setWorkoutData((prev) => ({
      ...prev,
      bodyweightLogs: [
        ...prev.bodyweightLogs,
        { id: uuidv4(), date: logDate, bodyweight, unit: weightUnit },
      ],
    }));

    Toast.show({ text: `${bodyweight}${weightUnit}`, variant: "success" });
  };

  return (
    <Animated.ScrollView
      ref={scrollViewRef}
      horizontal
      pagingEnabled
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      overScrollMode="never"
      bounces={false}
      scrollEnabled={!isInputFocused && !isAnimating}
      scrollEventThrottle={16}
      onScroll={scrollHandler}
      onMomentumScrollBegin={() => { setIsAnimating(true); }}
      onMomentumScrollEnd={() => { setIsAnimating(false); }}
    >
      <View style={{ width: screenWidth }}>
        <SafeArea style={styles.safeArea} edges={["left", "right"]}>
          <View style={styles.container}>
            <LogLift
              onInputFocus={handleInputFocus}
              onInputBlur={handleInputBlur}
              editingEnabled={!isAnimating}
              title={logLiftTitle}
              description={logLiftDescription}
              handleLog={handleLogLift}
              onClose={onClose}
            />
          </View>
        </SafeArea>
      </View>
      <View style={{ width: screenWidth }}>
        <SafeArea style={styles.safeArea} edges={["left", "right"]}>
          <View style={styles.container}>
            <LogBodyweight
              onInputFocus={handleInputFocus}
              onInputBlur={handleInputBlur}
              editingEnabled={!isAnimating}
              title={logBodyweightTitle}
              description={logBodyweightDescription}
              handleLog={handleLogBodyweight}
              onClose={onClose}
            />
          </View>
        </SafeArea>
      </View>
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: Platform.OS === "ios" ? 20 : 0,
  },
  safeArea: {
    paddingTop: 0,
  },
});
