import { useState } from "react";
import AlertDialog from "@/components/ui/AlertDialog";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import type { WorkoutRoutine } from "@/lib/workout/sessionTypes";

type Start = { routine?: WorkoutRoutine; title?: string; onStarted?: () => void };

/**
 * Starts a workout. One that is already running would lose its sets, so that
 * asks first: render `dialog` on the screen.
 */
export default function useStartWorkout() {
  const { activeSession, startWorkout } = useWorkoutSession();
  const [pending, setPending] = useState<Start | null>(null);

  const run = ({ routine, title, onStarted }: Start) => {
    startWorkout(routine, title);
    onStarted?.();
  };
  const start = (next: Start) => {
    if (activeSession) setPending(next);
    else run(next);
  };

  const dialog = (
    <AlertDialog
      open={pending !== null}
      onOpenChange={(open) => {
        if (!open) setPending(null);
      }}
      destructive
      title="Replace current workout?"
      description={`"${activeSession?.title ?? "Your workout"}" is still running. Starting ${
        pending?.title ?? pending?.routine?.title ?? "a new workout"
      } discards the sets you logged in it.`}
      confirmText="Start new"
      cancelText="Keep current"
      onConfirm={() => {
        if (pending) run(pending);
        setPending(null);
      }}
    />
  );
  return { start, dialog };
}
