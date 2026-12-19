import { useStoredJson } from "@/lib/storage/mmkv";
import { withPrepTick, type PrepTicks } from "./prepTicks";

const PREP_TICKS_KEY = "meal_prep_ticks";
const NO_TICKS: PrepTicks = {};

/** Which prep is done, and a toggle for it. */
export default function usePrepTicks() {
  const [ticks, setTicks] = useStoredJson<PrepTicks>(PREP_TICKS_KEY, NO_TICKS);
  return {
    isDone: (key: string) => key in ticks,
    toggle: (key: string) => {
      setTicks(withPrepTick(ticks, key, !(key in ticks), Date.now()));
    },
  };
}
