import type { SkinStepKind } from "@/shared/skin/skinRoutine";

export type SkinDayLog = {
  am: SkinStepKind[];
  pm: SkinStepKind[];
};

export type SkinRoutineLogs = Partial<Record<string, SkinDayLog>>;

export type SkinPeriod = "am" | "pm";

const MAX_LOG_DAYS = 90;

/** Local calendar day key in `YYYY-MM-DD` format (avoids UTC midnight drift). */
export function skinDayKey(dateOrMs: Date | number = Date.now()): string {
  const d = typeof dateOrMs === "number" ? new Date(dateOrMs) : dateOrMs;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Keeps at most the latest 90 non-empty day keys to prevent unbounded MMKV growth. */
export function pruneRoutineLogs(logs: SkinRoutineLogs, maxDays = MAX_LOG_DAYS): SkinRoutineLogs {
  const keys = Object.keys(logs)
    .filter((k) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
      const entry = logs[k];
      return entry !== undefined && entry.am.length + entry.pm.length > 0;
    })
    .sort((a, b) => b.localeCompare(a))
    .slice(0, maxDays);

  const out: SkinRoutineLogs = {};
  for (const key of keys) {
    const entry = logs[key];
    if (entry) out[key] = entry;
  }
  return out;
}

/** Immutably toggles one AM/PM step for `dayKey` and prunes stale entries. */
export function toggleStepInLogs(
  logs: SkinRoutineLogs,
  dayKey: string,
  period: SkinPeriod,
  stepKind: SkinStepKind,
): { nextLogs: SkinRoutineLogs; completed: boolean; completedCount: number } {
  const current = logs[dayKey] ?? { am: [], pm: [] };
  const list = current[period];
  const exists = list.includes(stepKind);
  const nextList = exists ? list.filter((k) => k !== stepKind) : [...list, stepKind];
  const nextDay: SkinDayLog = { ...current, [period]: nextList };
  const nextLogs = pruneRoutineLogs({ ...logs, [dayKey]: nextDay });
  return {
    nextLogs,
    completed: !exists,
    completedCount: nextList.length,
  };
}

/**
 * Counts consecutive days ending today (or yesterday if today hasn't started yet)
 * with at least one logged routine step. Gentle consistency metric — never punitive.
 */
export function computeSkinStreak(logs: SkinRoutineLogs, nowMs = Date.now()): number {
  let streak = 0;
  const cursor = new Date(nowMs);
  cursor.setHours(12, 0, 0, 0);

  const todayEntry = logs[skinDayKey(cursor)];
  const todayHasAny = (todayEntry?.am.length ?? 0) + (todayEntry?.pm.length ?? 0) > 0;
  if (!todayHasAny) {
    cursor.setDate(cursor.getDate() - 1);
  }

  for (let i = 0; i < MAX_LOG_DAYS; i++) {
    const entry = logs[skinDayKey(cursor)];
    const hasAny = (entry?.am.length ?? 0) + (entry?.pm.length ?? 0) > 0;
    if (!hasAny) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

/** Counts how many of the last `days` calendar days had at least one step logged. */
export function countConsistentDays(logs: SkinRoutineLogs, days = 7, nowMs = Date.now()): number {
  let count = 0;
  const cursor = new Date(nowMs);
  cursor.setHours(12, 0, 0, 0);
  for (let i = 0; i < days; i++) {
    const entry = logs[skinDayKey(cursor)];
    if ((entry?.am.length ?? 0) + (entry?.pm.length ?? 0) > 0) count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}
