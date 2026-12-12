import { Platform } from "react-native";
import { FadeIn, FadeOut, LinearTransition, ReduceMotion } from "react-native-reanimated";
import { duration, spring } from "./tokens";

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

export const listEntering = FadeIn.duration(duration.base).reduceMotion(ReduceMotion.System);

export const listExiting = FadeOut.duration(duration.fast).reduceMotion(ReduceMotion.System);

/**
 * How long a fling on a picker wheel or ruler glides. Android's "normal"
 * (0.985) stopped a hard swipe after ~5 rows or a few kg, so a jump like
 * 1998 -> 1975 or 70 -> 95 kg took many swipes (ISS-019). Slow drags snap
 * exactly as before; only the glide after letting go is longer.
 */
export const PICKER_DECELERATION = Platform.OS === "android" ? 0.996 : 0.998;
