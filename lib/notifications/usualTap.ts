import { LOG_USUAL_ACTION, UNDO_LOG_ACTION } from "./actions";

/** A button pressed on a meal notification, as the background task receives it. */
export type MealTap = {
  action: typeof LOG_USUAL_ACTION | typeof UNDO_LOG_ACTION;
  /** One per notification shown, so a tap is answered once. */
  key: string;
  /** The notification to replace or take away. */
  identifier: string;
  /** The meal to copy, or the copy to take back. */
  mealId: string;
  slot: unknown;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** What we attached to the notification. The background task can get it as JSON text instead of an object. */
function contentData(content: Record<string, unknown>): Record<string, unknown> {
  if (typeof content.dataString === "string") {
    try {
      const parsed: unknown = JSON.parse(content.dataString);
      if (isRecord(parsed)) return parsed;
    } catch {
      // Not ours to read; fall through to the object.
    }
  }
  return isRecord(content.data) ? content.data : {};
}

/** One notification shown once. The date: a daily reminder keeps its identifier. */
export const tapKey = (identifier: string, date: unknown) => `${identifier}@${String(date)}`;

/** Reads a "Log it" or "Undo" press; null for anything else, such as a notification arriving. */
export function readMealTap(payload: unknown): MealTap | null {
  if (!isRecord(payload)) return null;
  const action = payload.actionIdentifier;
  if (action !== LOG_USUAL_ACTION && action !== UNDO_LOG_ACTION) return null;
  const { notification } = payload;
  if (!isRecord(notification) || !isRecord(notification.request)) return null;
  const { identifier, content } = notification.request;
  if (typeof identifier !== "string" || !isRecord(content)) return null;
  const { mealId, slot } = contentData(content);
  if (typeof mealId !== "string") return null;
  return { action, key: tapKey(identifier, notification.date), identifier, mealId, slot };
}
