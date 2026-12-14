import { useEffect } from "react";
import {
  cancelAnimation,
  Easing,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

type Options = {
  /** Calm ease-out settle (550 ms default). */
  duration?: number;
  /** Ease out: most of the value shows at once, then it settles. */
  settle?: boolean;
};

export default function useProgress({ duration = 550, settle = true }: Options = {}) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withTiming(1, {
      duration,
      ...(settle ? { easing: Easing.out(Easing.cubic) } : null),
    });

    return () => {
      cancelAnimation(progress);
      progress.value = 0;
    };
  }, [progress, duration, settle, reduceMotion]);

  return progress;
}
