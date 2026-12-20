import { useEffect, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";
import { hintAt, type HintSet } from "./hints";

const EVERY_MS = 3500;

/** The capture bar's hint, changing every few seconds. It holds still while paused or with reduced motion on. */
export default function useCaptureHint(set: HintSet, paused: boolean): string {
  const [turn, setTurn] = useState(0);
  const isStill = useReducedMotion() || paused;
  useEffect(() => {
    if (isStill) return;
    const timer = setInterval(() => {
      setTurn((now) => now + 1);
    }, EVERY_MS);
    return () => {
      clearInterval(timer);
    };
  }, [isStill]);
  return hintAt(set, turn);
}
