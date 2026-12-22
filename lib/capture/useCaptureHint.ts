import { useEffect, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { dayOf } from "@/lib/progress/streaks";
import { formatWeight } from "@/lib/units/localization";
import { dayRollover } from "@/shared/domain";
import { hintAt, type HintSet } from "./hints";

const EVERY_MS = 3500;

/** The capture bar's hint, changing every few seconds. It holds still while paused or with reduced motion on. */
export default function useCaptureHint(set: HintSet, paused: boolean): string {
  const [turn, setTurn] = useState(0);
  const { data } = useProfile();
  const weighIns = useWeighIns();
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
  const weightLabel = data?.weight ? formatWeight(data.weight, data.measurementSystem) : undefined;
  const rollover = dayRollover(data);
  const today = dayOf(Date.now(), rollover);
  const weighedToday = weighIns.some((w) => dayOf(w.at, rollover) === today);
  return hintAt(set, turn, weightLabel, data?.injuries, weighedToday);
}
