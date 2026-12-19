import { useState } from "react";
import { Modal } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import LiveWorkout from "../live/LiveWorkout";

/** The running workout, over every screen until it's finished or made small. */
export default function ActiveWorkoutModal() {
  const { activeSession, isWorkoutModalVisible, minimizeWorkout, restTimer } = useWorkoutSession();
  /** The rest that was swiped down, by when it started: the next one opens large again. */
  const [smallRest, setSmallRest] = useState<number | null>(null);

  if (!activeSession) return null;
  const isRestLarge = restTimer.active && smallRest !== restTimer.startedAt;
  return (
    <Modal
      visible={isWorkoutModalVisible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (isRestLarge) setSmallRest(restTimer.startedAt);
        else minimizeWorkout();
      }}
    >
      <SafeAreaProvider>
        <LiveWorkout key={activeSession.id} session={activeSession} isRestLarge={isRestLarge} setSmallRest={setSmallRest} />
      </SafeAreaProvider>
    </Modal>
  );
}
