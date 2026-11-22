import { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { duration, spring } from "./tokens";

/**
 * Shared layout animations for list inserts/removals — subtle, `spring.smooth`.
 * Reanimated honors the OS reduce-motion setting for these by default.
 *
 *   <Animated.View entering={listEntering} exiting={listExiting} layout={listLayout}>
 */
export const listLayout = LinearTransition.springify()
  .damping(spring.smooth.damping)
  .stiffness(spring.smooth.stiffness)
  .mass(spring.smooth.mass);

export const listEntering = FadeIn.duration(duration.base);

export const listExiting = FadeOut.duration(duration.fast);
