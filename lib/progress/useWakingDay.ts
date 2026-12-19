import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useProfile } from "@/lib/db/hooks";
import { dayRollover } from "@/shared/domain";
import { dayOf } from "./streaks";

/** The day it is now, read again whenever the app comes back. Key a screen by it to start it fresh each day. */
export default function useWakingDay(): number {
  const rollover = dayRollover(useProfile().data);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setNow(Date.now());
    });
    return () => {
      sub.remove();
    };
  }, []);
  return dayOf(now, rollover);
}
