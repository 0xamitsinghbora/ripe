import { getMealsBetween } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { t } from "@/lib/i18n/engine";
import { isLogged } from "@/lib/progress/streaks";

/** What the widget shows, read straight from MMKV (works in the headless task). */
export type WidgetSnapshot = {
  eaten: number;
  target: number;
  labels: { title: string; over: string; protein: string; scan: string; quick: string; again: string };
};

export function readWidgetSnapshot(now = Date.now()): WidgetSnapshot {
  const start = new Date(now).setHours(0, 0, 0, 0);
  const meals = getMealsBetween(start, start + 36 * 60 * 60 * 1000).filter(
    (m) => isLogged(m) && new Date(m.createdAt).setHours(0, 0, 0, 0) === start,
  );
  const eaten = meals.reduce((sum, m) => sum + (m.totalMacros?.calories ?? 0), 0);
  const protein = meals.reduce((sum, m) => sum + (m.totalMacros?.protein ?? 0), 0);
  const { targets } = getProfile();
  const over = Math.round(eaten - targets.calories);
  return {
    eaten,
    target: targets.calories,
    labels: {
      title: over > 0 ? t("widget.over") : t("widget.left"),
      over: t("widget.overBy", { count: over }),
      protein: t("widget.protein", { eaten: Math.round(protein), target: Math.round(targets.protein) }),
      scan: t("widget.scan"),
      quick: t("widget.quick"),
      again: t("widget.again"),
    },
  };
}
