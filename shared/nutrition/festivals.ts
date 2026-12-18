/**
 * The festival calendar and festival banking: eating 100 kcal less on the
 * days before a festival so the festival days have room, the week's total
 * unchanged.
 */
import { addDays, isPaused, type DayAdjustment, type PlanPause } from "./dayTargets";

export const FESTIVALS = [
  "diwali",
  "holi",
  "eid_al_fitr",
  "eid_al_adha",
  "christmas",
  "pongal",
  "onam",
  "durga_puja",
] as const;
export type Festival = (typeof FESTIVALS)[number];

export const FESTIVAL_NAMES: Record<Festival, string> = {
  diwali: "Diwali",
  holi: "Holi",
  eid_al_fitr: "Eid al-Fitr",
  eid_al_adha: "Eid al-Adha",
  christmas: "Christmas",
  pongal: "Pongal",
  onam: "Onam",
  durga_puja: "Durga Puja",
};

/**
 * Festival days ("yyyy-MM-dd"), main day first, then the day after when it is
 * eaten like one too. From the central government's gazetted holiday list
 * (DoPT, 16 Jul 2026) and panchang dates; Eids can move a day with the moon.
 * Add each new year before it starts. Missing on purpose until confirmed:
 * Pongal and Durga Puja 2027.
 */
export const FESTIVAL_DATES: readonly { festival: Festival; days: readonly string[] }[] = [
  { festival: "christmas", days: ["2026-12-25"] },
  { festival: "pongal", days: ["2027-01-15"] },
  { festival: "eid_al_fitr", days: ["2027-03-10"] },
  { festival: "holi", days: ["2027-03-23"] },
  { festival: "eid_al_adha", days: ["2027-05-17"] },
  { festival: "onam", days: ["2027-09-12"] },
  // Saptami and Ashtami: the days every calendar agrees on (Navami and Dashami vary by region).
  { festival: "durga_puja", days: ["2027-10-06", "2027-10-07"] },
  { festival: "diwali", days: ["2027-10-29", "2027-10-30"] },
  { festival: "christmas", days: ["2027-12-25"] },
];

/** Days ahead the festival card shows up. */
export const FESTIVAL_NOTICE_DAYS = 5;

const dayFromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).setHours(0, 0, 0, 0);
};

/**
 * The next festival, among those the user keeps, whose first day is 1 to 5
 * days away. Null otherwise.
 */
export function upcomingFestival(
  today: number,
  kept: readonly Festival[] = FESTIVALS,
): { festival: Festival; days: number[] } | null {
  for (const entry of [...FESTIVAL_DATES].sort((a, b) => a.days[0].localeCompare(b.days[0]))) {
    if (!kept.includes(entry.festival)) continue;
    const days = entry.days.map(dayFromKey);
    if (days[0] > today && days[0] <= addDays(today, FESTIVAL_NOTICE_DAYS)) return { festival: entry.festival, days };
  }
  return null;
}

const BANK_PER_DAY = 100;

/**
 * Moves calories toward the festival: 100 kcal less on up to 4 days before
 * it (from today, never under the floor, never on a paused day), the total
 * shared out over the festival days. The week's total stays the same.
 */
export function festivalBanking(input: {
  id: string;
  base: number;
  floor: number;
  today: number;
  festivalDays: readonly number[];
  daysBefore?: number;
  pause?: PlanPause;
}): DayAdjustment[] {
  const first = Math.min(...input.festivalDays);
  if (input.festivalDays.length === 0 || first <= input.today) return [];
  const trim = Math.min(BANK_PER_DAY, Math.max(0, input.base - input.floor));
  if (trim === 0) return [];

  const before: number[] = [];
  for (let d = addDays(first, -(input.daysBefore ?? 4)); d < first; d = addDays(d, 1)) {
    if (d >= input.today && !isPaused(input.pause, d)) before.push(d);
  }
  if (before.length === 0) return [];

  const saved = trim * before.length;
  const feast = [...input.festivalDays].sort((a, b) => a - b);
  const each = Math.floor(saved / feast.length);
  return [
    ...before.map((day) => ({ id: input.id, day, kcal: -trim, reason: "festival_bank" as const })),
    ...feast.map((day, i) => ({
      id: input.id,
      day,
      // The first day takes any remainder, so the totals match exactly.
      kcal: each + (i === 0 ? saved - each * feast.length : 0),
      reason: "festival_day" as const,
    })),
  ];
}
