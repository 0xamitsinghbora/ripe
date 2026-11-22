/**
 * Shared with the statistics screens. Kept in lib so components don't have to
 * import types out of route files (which expo-router treats as screens).
 */
export type TimeFrame = "7D" | "1M" | "3M" | "1Y" | "All";

export type StatisticsType = "score" | "oneRepMax";
