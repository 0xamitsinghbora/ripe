import { useRouter, useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { nextMoment } from "@/lib/home/nextMoment";

/** Long enough for the weight sheet to close, or the launch to settle. */
const SETTLE_MS = 900;

/**
 * Opens a full-screen moment when one is due. Only from a tab or Progress:
 * never over the camera, a workout or a half-filled form.
 */
export default function MomentWatcher() {
  const router = useRouter();
  const segments: string[] = useSegments();
  const isCalm = segments.includes("(tabs)") || segments.at(-1) === "progress";
  const weighIns = useWeighIns();
  const notice = useProfile().planNotice;
  const [visit, setVisit] = useState(0);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setVisit((v) => v + 1);
    });
    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!isCalm) return;
    const timer = setTimeout(() => {
      const moment = nextMoment();
      if (!moment) return;
      moment.markShown();
      router.push(moment.href);
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isCalm, weighIns, notice, visit, router]);

  return null;
}
