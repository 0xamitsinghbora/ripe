import { useWorkoutContext } from "@/context/WorkoutContext";
import SettingsGroup from "../SettingsGroup";
import SettingsItem from "../SettingsItem";

import { Exercise } from "@/zod/schemas/workout/ExerciseSchema";
import { WorkoutData } from "@/zod/schemas/workout/WorkoutDataSchema";
import { Toast } from "@/components/ui/Toast";
import uuidv4 from "@/lib/utils/uuidv4";

export default function DummyData() {
  const { setWorkoutData } = useWorkoutContext();

  if (!__DEV__) return null;

  const loadDummyData = () => {
    const exercisesMap: Record<string, Exercise> = {};
    for (let i = 1; i <= 50; i++) {
      const id = uuidv4();
      exercisesMap[id] = { id, name: `Exercise ${i}`, isFavorite: false };
    }
    const liftLogs: WorkoutData["liftLogs"] = [];
    const bodyweightLogs: WorkoutData["bodyweightLogs"] = [];
    const endDate = new Date();
    const startDate = new Date();
    startDate.setFullYear(endDate.getFullYear() - 1);
    for (
      let date = new Date(startDate);
      date <= endDate;
      date.setDate(date.getDate() + 1)
    ) {
      bodyweightLogs.push({
        id: uuidv4(),
        date: new Date(date),
        bodyweight: Math.round(Math.random() * 30 + 50),
      });
      const day = date.getDay();
      if (day >= 1 && day <= 5) {
        const exercisesList = Object.values(exercisesMap);
        for (let j = 0; j < 20; j++) {
          const exercise =
            exercisesList[Math.floor(Math.random() * exercisesList.length)];
          liftLogs.push({
            id: uuidv4(),
            date: new Date(date),
            exercise,
            reps: Math.floor(Math.random() * 10) + 1,
            weight: Math.round(Math.random() * 80 + 20),
          });
        }
      }
    }
    setWorkoutData(() => ({
      exercises: exercisesMap,
      liftLogs,
      bodyweightLogs,
    }));

    Toast.show({ text: "Dummy data loaded", variant: "success" });
  };

  const clearDummyData = () => {
    setWorkoutData(() => ({
      exercises: {},
      liftLogs: [],
      bodyweightLogs: [],
    }));

    Toast.show({ text: "Dummy data cleared", variant: "success" });
  };

  return (
    <SettingsGroup>
      <SettingsItem text="Load Dummy Data" onPress={loadDummyData} />
      <SettingsItem text="Clear Dummy Data" onPress={clearDummyData} />
    </SettingsGroup>
  );
}
