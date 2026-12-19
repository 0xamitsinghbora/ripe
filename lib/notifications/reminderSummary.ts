import type { NotificationKind, NotificationSettings } from "./planner";

/** The switches on the Reminders screen. */
const SWITCHES = ["mealReminders", "waterReminders", "prepReminders", "nudges", "planUpdates", "weeklyReport"] as const;

/** "3 on", or "Off": the Reminders row on You. */
export function remindersValue(settings: NotificationSettings & { enabled: boolean }): string {
  const on = settings.enabled ? SWITCHES.filter((key) => settings[key]).length : 0;
  return on === 0 ? "Off" : `${on} on`;
}

const KIND_NAMES: Record<NotificationKind, string> = {
  meal: "Meals",
  hydration: "Water",
  streak: "Streak saver",
  nudge: "Come-back notes",
  plan: "Plan check-ins",
  tape: "Measuring",
  weekly: "Weekly report",
  prep: "Prep for tomorrow",
  trial: "Trial ending",
};

/** The kinds that stopped themselves, with what the screen calls them. */
export function pausedKinds(mutedKinds: NotificationSettings["mutedKinds"]): { kind: NotificationKind; name: string }[] {
  return (Object.keys(KIND_NAMES) as NotificationKind[])
    .filter((kind) => mutedKinds[kind] !== undefined)
    .map((kind) => ({ kind, name: KIND_NAMES[kind] }));
}
