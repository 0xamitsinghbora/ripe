import { Platform } from "react-native";
import {
  Easing,
  FadeIn,
  FadeOut,
  Keyframe,
  LinearTransition,
  ReduceMotion,
} from "react-native-reanimated";
import { curves, duration, spring } from "./theme";

/** Worklet easing functions built from the `curves` tokens. */
const easing = {
  out: Easing.bezierFn(...curves.out),
  inOut: Easing.bezierFn(...curves.inOut),
  drawer: Easing.bezierFn(...curves.drawer),
};

/**
 * Shared layout animations for list inserts/removals — subtle, `spring.smooth`.
 * Reanimated honors the OS reduce-motion setting for these.
 *
 *   <Animated.View entering={listEntering} exiting={listExiting} layout={listLayout}>
 */
export const listLayout = LinearTransition.springify()
  .damping(spring.smooth.damping)
  .stiffness(spring.smooth.stiffness)
  .mass(spring.smooth.mass)
  .reduceMotion(ReduceMotion.System);

export const listEntering = FadeIn.duration(duration.base)
  .easing(easing.out)
  .reduceMotion(ReduceMotion.System);

/** Exits are faster than entrances: the system is responding, not presenting. */
export const listExiting = FadeOut.duration(duration.fast)
  .easing(easing.out)
  .reduceMotion(ReduceMotion.System);

/**
 * Something small appearing in place (a checkmark, a badge, a dialog). Never
 * from scale 0: nothing in the real world appears from nothing, so it starts
 * slightly small and transparent.
 */
export const popIn = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.9 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: easing.out },
})
  .duration(200)
  .reduceMotion(ReduceMotion.System);

/**
 * Rare, earned moments only (workout finished, goal reached): a small
 * overshoot for delight. Too much for anything seen daily.
 */
export const celebrateIn = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.7 }] },
  60: { opacity: 1, transform: [{ scale: 1.05 }], easing: easing.out },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: easing.inOut },
})
  .duration(450)
  .reduceMotion(ReduceMotion.System);

/**
 * How long a fling on a picker wheel or ruler glides. Android's "normal"
 * (0.985) stopped a hard swipe after ~5 rows or a few kg, so a jump like
 * 1998 -> 1975 or 70 -> 95 kg took many swipes. Slow drags snap
 * exactly as before; only the glide after letting go is longer.
 */
export const PICKER_DECELERATION = Platform.OS === "android" ? 0.996 : 0.998;
