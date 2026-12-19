import type { BatchPrepStep } from "@/shared/api";

/** 70 -> "1 h 10 min". */
export function formatPrepMinutes(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** When a step starts, on a clock from 0:00, and how long it takes: "0:05 · 15 min". */
export function prepStepTime(step: Pick<BatchPrepStep, "startMinute" | "endMinute">): string {
  const start = Math.max(0, Math.round(step.startMinute));
  const clock = `${Math.floor(start / 60)}:${String(start % 60).padStart(2, "0")}`;
  const length = step.endMinute - step.startMinute;
  return length > 0 ? `${clock} · ${formatPrepMinutes(length)}` : clock;
}
