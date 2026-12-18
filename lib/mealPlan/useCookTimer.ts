import { useCallback, useEffect, useState } from "react";
import { haptic } from "@/lib/ui/haptics";
import {
  idleTimer,
  pauseTimer,
  remainingSeconds,
  startTimer,
  tickTimer,
  timerProgress,
  type CookTimerState,
} from "./cookTimer";

/**
 * A countdown for one cook-mode step. Re-created when `totalSeconds` changes
 * (the user moved to another step). Buzzes once when it finishes.
 *
 * Keep the screen on in the cook-mode screen with `useKeepAwake()` from
 * expo-keep-awake; this hook only runs the clock.
 */
export function useCookTimer(totalSeconds: number) {
  const [state, setState] = useState<CookTimerState>(() => idleTimer(totalSeconds));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setState(idleTimer(totalSeconds));
  }, [totalSeconds]);

  useEffect(() => {
    if (state.status !== "running") return;
    const id = setInterval(() => {
      const at = Date.now();
      setNow(at);
      setState((current) => {
        const next = tickTimer(current, at);
        if (next.status === "done" && current.status !== "done") haptic.success();
        return next;
      });
    }, 250);
    return () => { clearInterval(id); };
  }, [state.status]);

  const start = useCallback(() => {
    const at = Date.now();
    setNow(at);
    setState((s) => startTimer(s, at));
  }, []);
  const pause = useCallback(() => { setState((s) => pauseTimer(s, Date.now())); }, []);
  const reset = useCallback(() => { setState(idleTimer(totalSeconds)); }, [totalSeconds]);

  return {
    status: state.status,
    remaining: remainingSeconds(state, now),
    progress: timerProgress(state, now),
    start,
    pause,
    reset,
  };
}
