/** A session older than this is treated as forgotten, not in progress. */
export const STALE_SESSION_SECONDS = 12 * 60 * 60;

/** `4:05`, `12:30`, `1:02:09` — stopwatch format that grows an hours field. */
export default function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const ss = String(secs).padStart(2, "0");
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${ss}`;
  return `${mins}:${ss}`;
}
