/**
 * Cook-mode countdown state, kept as timestamps so it stays right when the app
 * sleeps or the screen re-renders late. Pure: the hook in useCookTimer.ts
 * drives it with Date.now().
 */
export type CookTimerState =
  | { status: "idle"; total: number }
  | { status: "running"; total: number; endsAt: number }
  | { status: "paused"; total: number; remaining: number }
  | { status: "done"; total: number };

export function idleTimer(totalSeconds: number): CookTimerState {
  return { status: "idle", total: totalSeconds };
}

/** Seconds left at `now`. */
export function remainingSeconds(state: CookTimerState, now: number): number {
  switch (state.status) {
    case "idle":
      return state.total;
    case "paused":
      return state.remaining;
    case "done":
      return 0;
    case "running":
      return Math.max(0, (state.endsAt - now) / 1000);
  }
}

export function startTimer(state: CookTimerState, now: number): CookTimerState {
  if (state.status === "running") return state;
  const remaining = state.status === "paused" ? state.remaining : state.total;
  return { status: "running", total: state.total, endsAt: now + remaining * 1000 };
}

export function pauseTimer(state: CookTimerState, now: number): CookTimerState {
  if (state.status !== "running") return state;
  return { status: "paused", total: state.total, remaining: remainingSeconds(state, now) };
}

/** Moves a running timer to "done" once its time is up; otherwise unchanged. */
export function tickTimer(state: CookTimerState, now: number): CookTimerState {
  if (state.status === "running" && remainingSeconds(state, now) <= 0) {
    return { status: "done", total: state.total };
  }
  return state;
}

/** Share of the time used, 0 to 1, for the ring. */
export function timerProgress(state: CookTimerState, now: number): number {
  if (state.total <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - remainingSeconds(state, now) / state.total));
}
