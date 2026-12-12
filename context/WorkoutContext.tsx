import { workoutConfig } from "@/config/workoutConfig";
import { storage, subscribeToKey } from "@/lib/storage/mmkv";
import uuidv4 from "@/lib/utils/uuidv4";
import type { Exercise } from "@/zod/schemas/workout/ExerciseSchema";
import {
  WorkoutDataSchema,
  type WorkoutData,
} from "@/zod/schemas/workout/WorkoutDataSchema";
import React, { createContext, useContext, useEffect, useState } from "react";

type WorkoutContextValue = {
  workoutData: WorkoutData;
  setWorkoutData: React.Dispatch<React.SetStateAction<WorkoutData>>;
  resetWorkoutData: () => void;
  exportData: () => string;
  importData: (json: string) => void;
};

const defaultState = WorkoutDataSchema.parse(undefined);
const WorkoutContext = createContext<WorkoutContextValue | undefined>(undefined);

type Props = {
  children: React.ReactNode;
};

function seedExercises(): Record<string, Exercise> {
  return workoutConfig.defaultExercises.reduce<Record<string, Exercise>>(
    (acc, name) => {
      const id = uuidv4();
      acc[id] = { id, name, isFavorite: false };
      return acc;
    },
    {}
  );
}

export default function WorkoutContextProvider({ children }: Props) {
  const [workoutData, setWorkoutData] = useState<WorkoutData>(() => {
    const raw = storage.getString(workoutConfig.storageKey);
    if (raw) {
      try {
        return WorkoutDataSchema.parse(JSON.parse(raw));
      } catch {
        storage.delete(workoutConfig.storageKey);
      }
    }

    return { ...defaultState, exercises: seedExercises() };
  });

  const resetWorkoutData = () => {
    setWorkoutData({ ...defaultState, exercises: seedExercises() });
  };

  const exportData = () => JSON.stringify(workoutData, null, 2);

  const importData = (json: string) => {
    setWorkoutData(WorkoutDataSchema.parse(JSON.parse(json)));
  };

  useEffect(() => {
    storage.set(workoutConfig.storageKey, JSON.stringify(workoutData));
  }, [workoutData]);

  // Follow writes from elsewhere (sync pulling another device's logs). A
  // cleared key means the account changed: start empty, don't re-seed, or the
  // seeds would be pushed into the account being restored.
  useEffect(
    () =>
      subscribeToKey(workoutConfig.storageKey, () => {
        const raw = storage.getString(workoutConfig.storageKey);
        setWorkoutData((current) => {
          if (raw === JSON.stringify(current)) return current;
          if (!raw) return { ...defaultState };
          try {
            return WorkoutDataSchema.parse(JSON.parse(raw));
          } catch {
            return current;
          }
        });
      }),
    []
  );

  return (
    <WorkoutContext.Provider
      value={{ workoutData, setWorkoutData, resetWorkoutData, exportData, importData }}
    >
      {children}
    </WorkoutContext.Provider>
  );
}

export function useWorkoutContext() {
  const context = useContext(WorkoutContext);
  if (context === undefined) {
    throw new Error(
      "useWorkoutContext must be used within a WorkoutContextProvider"
    );
  }
  return context;
}
