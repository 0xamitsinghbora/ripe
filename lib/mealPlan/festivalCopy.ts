import { differenceInCalendarDays } from "date-fns";
import type { DayAdjustment } from "@/shared/nutrition/dayTargets";
import { FESTIVAL_NAMES, type Festival } from "@/shared/nutrition/festivals";

const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long" });

/** "Diwali is on Thursday", "Diwali is tomorrow", "Diwali is here". */
function whenLine(festival: Festival, firstDay: number, today: number): string {
  const name = FESTIVAL_NAMES[festival];
  const away = differenceInCalendarDays(firstDay, today);
  if (away <= 0) return `${name} is here`;
  return away === 1 ? `${name} is tomorrow` : `${name} is on ${weekday.format(firstDay)}`;
}

/** The festival card: when it is, and what the plan moves to make room. */
export function festivalCopy(input: {
  festival: Festival;
  days: readonly number[];
  adjustments: readonly DayAdjustment[];
  today: number;
}): { when: string; title: string; body: string } {
  const { festival, days, adjustments, today } = input;
  const when = whenLine(festival, days[0], today);
  const before = adjustments.filter((a) => a.reason === "festival_bank");
  const feast = adjustments.filter((a) => a.reason === "festival_day");
  if (before.length === 0 || feast.length === 0) {
    return { when, title: "Enjoy it", body: "Eat what you like with your people. Your plan is here the day after." };
  }
  const less = Math.abs(before[0].kcal);
  const more = Math.min(...feast.map((a) => a.kcal));
  const from = before.length === 1 ? "the day before" : `the ${before.length} days before`;
  const names = feast.map((a) => weekday.format(a.day)).join(" and ");
  const extra = feast.length === 1 ? `${names} has ${more} extra` : `${names} have ${more} extra each`;
  return { when, title: "We've made room for it", body: `${less} less on ${from}, so ${extra}. Your month stays on track.` };
}
