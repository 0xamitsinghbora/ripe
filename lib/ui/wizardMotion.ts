import { useCallback } from "react";
import {
  type EntryAnimationsValues,
  type ExitAnimationsValues,
  type LayoutAnimation,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

/** Horizontal slide animation pair driven by a shared `-1 | 0 | 1` direction value. */
export function useWizardSlide() {
  const direction = useSharedValue<-1 | 0 | 1>(0);

  const setDirection = useCallback(
    (next: -1 | 0 | 1) => {
      direction.value = next;
    },
    [direction]
  );

  const entering = (values: EntryAnimationsValues): LayoutAnimation => {
    "worklet";
    const targetX = Math.round(values.targetOriginX);
    const width = Math.ceil(values.windowWidth);
    return {
      initialValues: {
        originX: targetX + width * direction.value,
      },
      animations: { originX: withTiming(targetX) },
    };
  };

  const exiting = (values: ExitAnimationsValues): LayoutAnimation => {
    "worklet";
    const startX = Math.round(values.currentOriginX);
    const width = Math.ceil(values.windowWidth);
    return {
      initialValues: { originX: startX },
      animations: {
        originX: withTiming(startX + width * direction.value * -1),
      },
    };
  };

  return { setDirection, entering, exiting };
}
