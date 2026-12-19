import { formatTime } from "./temporal";

/** Minutes after midnight as the user's clock shows them: "10:00 PM". */
export function clockTime(minutes: number): string {
  return formatTime(new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60));
}
