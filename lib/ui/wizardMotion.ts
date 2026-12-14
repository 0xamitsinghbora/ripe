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
    return {
      initialValues: {
        originX: values.targetOriginX + values.windowWidth * direction.value,
      },
      animations: { originX: withTiming(values.targetOriginX) },
    };
  };

  const exiting = (values: ExitAnimationsValues): LayoutAnimation => {
    "worklet";
    return {
      initialValues: { originX: values.currentOriginX },
      animations: {
        originX: withTiming(values.currentOriginX + values.windowWidth * direction.value * -1),
      },
    };
  };

  return { setDirection, entering, exiting };
}
