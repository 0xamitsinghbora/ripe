import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";

const DURATION = 450;

/** easeOutCubic — fast start, gentle landing (matches `spring.smooth` feel). */
function ease(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Returns `target`, but tweened from the previous value whenever it changes,
 * so numbers count up/down instead of jumping. The first render shows the
 * value directly (no count-up on mount). Honors the OS reduce-motion setting.
 *
 * JS-driven (≈27 renders per change) — fine for a handful of hero numbers;
 * don't use it inside long lists.
 */
export default function useCountUp(target: number): number {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(target);
  const displayRef = useRef(target);

  useEffect(() => {
    const from = displayRef.current;
    if (reduceMotion || from === target || !Number.isFinite(target)) {
      displayRef.current = target;
      setDisplay(target);
      return;
    }
    let frame = 0;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / DURATION);
      const next = from + (target - from) * ease(t);
      displayRef.current = next;
      setDisplay(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [target, reduceMotion]);

  return display;
}
