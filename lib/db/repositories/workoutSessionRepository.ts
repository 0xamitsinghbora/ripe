import { parseJson, readJson, storage, subscribeToOthers, writeOwn } from "../../storage/mmkv";
import type { WorkoutRoutine, WorkoutSession } from "../../workout/sessionTypes";

const ACTIVE_SESSION_KEY = "workout_active_session";
const WORKOUT_HISTORY_KEY = "workout_history";
const WORKOUT_ROUTINES_KEY = "workout_routines";

export function readActiveSession(): WorkoutSession | null {
  return readJson<WorkoutSession | null>(ACTIVE_SESSION_KEY, null);
}

export function writeActiveSession(session: WorkoutSession | null): void {
  writeOwn(ACTIVE_SESSION_KEY, session);
}

export function readWorkoutHistory(): WorkoutSession[] {
  return readJson<WorkoutSession[]>(WORKOUT_HISTORY_KEY, []);
}

export function writeWorkoutHistory(history: WorkoutSession[]): void {
  writeOwn(WORKOUT_HISTORY_KEY, history);
}

export function readWorkoutRoutines(): WorkoutRoutine[] {
  return readJson<WorkoutRoutine[]>(WORKOUT_ROUTINES_KEY, []);
}

export function writeWorkoutRoutines(routines: WorkoutRoutine[]): void {
  writeOwn(WORKOUT_ROUTINES_KEY, routines);
}

function followArray<T>(key: string, onChange: (next: (current: T[]) => T[]) => void): () => void {
  return subscribeToOthers(key, () => {
    const raw = storage.getString(key);
    onChange((current) => {
      if (raw === JSON.stringify(current)) return current;
      if (!raw) return [];
      return parseJson<T[]>(raw, current);
    });
  });
}

export function subscribeWorkoutSessionStore(handlers: {
  onActiveSession: (updater: (current: WorkoutSession | null) => WorkoutSession | null) => void;
  onHistory: (updater: (current: WorkoutSession[]) => WorkoutSession[]) => void;
  onRoutines: (updater: (current: WorkoutRoutine[]) => WorkoutRoutine[]) => void;
}): () => void {
  const unsubscribeActive = subscribeToOthers(ACTIVE_SESSION_KEY, () => {
    const raw = storage.getString(ACTIVE_SESSION_KEY);
    handlers.onActiveSession((current) => {
      if (!raw) return null;
      if (current && raw === JSON.stringify(current)) return current;
      return parseJson<WorkoutSession | null>(raw, current);
    });
  });
  const unsubscribeHistory = followArray<WorkoutSession>(WORKOUT_HISTORY_KEY, handlers.onHistory);
  const unsubscribeRoutines = followArray<WorkoutRoutine>(WORKOUT_ROUTINES_KEY, handlers.onRoutines);

  return () => {
    unsubscribeActive();
    unsubscribeHistory();
    unsubscribeRoutines();
  };
}
