import { useCallback, useEffect, useState } from "react";
import { restLeft } from "./liveSession";
import type { RestTimerState } from "./sessionTypes";

const NO_REST: RestTimerState = {
  active: false,
  remainingSeconds: 0,
  totalSeconds: 0,
  endsAt: 0,
  startedAt: 0,
};

/**
 * Manages the active workout's countdown rest timer. Ticks smoothly while the
 * workout modal is visible (and otherwise updates once per second when active).
 */
export function useRestTimer(isModalVisible: boolean, onComplete?: () => void) {
  const [restTimer, setRestTimer] = useState<RestTimerState>(NO_REST);

  useEffect(() => {
    if (!restTimer.active) return;
    const tick = () => {
      const remainingSeconds = restLeft(restTimer.endsAt, Date.now());
      if (remainingSeconds > 0) {
        setRestTimer((prev) =>
          prev.remainingSeconds === remainingSeconds ? prev : { ...prev, remainingSeconds },
        );
        return;
      }
      setRestTimer(NO_REST);
      onComplete?.();
    };
    const interval = setInterval(tick, 500);
    return () => {
      clearInterval(interval);
    };
  }, [restTimer.active, restTimer.endsAt, isModalVisible, onComplete]);

  const startRestTimer = useCallback((seconds: number, exerciseName?: string) => {
    const startedAt = Date.now();
    setRestTimer({
      active: true,
      remainingSeconds: seconds,
      totalSeconds: seconds,
      endsAt: startedAt + seconds * 1000,
      startedAt,
      exerciseName,
    });
  }, []);

  const adjustRestTimer = useCallback((deltaSeconds: number) => {
    setRestTimer((prev) => {
      if (!prev.active) return prev;
      const endsAt = prev.endsAt + deltaSeconds * 1000;
      const remainingSeconds = restLeft(endsAt, Date.now());
      return {
        ...prev,
        endsAt,
        remainingSeconds,
        totalSeconds: Math.max(prev.totalSeconds, remainingSeconds),
      };
    });
  }, []);

  const skipRestTimer = useCallback(() => {
    setRestTimer(NO_REST);
  }, []);

  return { restTimer, startRestTimer, adjustRestTimer, skipRestTimer };
}
