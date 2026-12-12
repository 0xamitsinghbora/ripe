/** Ripe is for adults only: under-18s would need parental consent (DPDP). */
export const MIN_AGE = 18;
const MAX_AGE = 100;
/** Where the wheel starts: a typical user's age, not anyone's answer. */
const START_AGE = 28;

/**
 * Birth years someone can pick, oldest first, and the year the wheel starts
 * on. The youngest year makes them at least MIN_AGE by the end of this year.
 */
export function birthYearRange(now = new Date()) {
  const thisYear = now.getFullYear();
  const latest = thisYear - MIN_AGE;
  const earliest = thisYear - MAX_AGE;
  const years = Array.from({ length: latest - earliest + 1 }, (_, i) => earliest + i);
  return { years, start: thisYear - START_AGE };
}

/**
 * The year that makes someone MIN_AGE this year: they may still be MIN_AGE - 1
 * today, so their birth month is asked too (ISS-034).
 */
export function needsBirthMonth(year: number, now = new Date()) {
  return year === now.getFullYear() - MIN_AGE;
}

/**
 * Only the year is asked, so the day is the middle of it (1 July): the age
 * worked out from it is then never more than half a year off. The youngest
 * year waits for the month: until then it's 31 December, which counts as
 * MIN_AGE only on the last day of the year, when everyone born then is.
 */
export function birthDateForYear(year: number, now = new Date()) {
  if (needsBirthMonth(year, now)) return new Date(year, 11, 31).getTime();
  return new Date(year, 6, 1).getTime();
}

/**
 * The birth date for the youngest year once the month is known (0-11). In
 * this month the day decides: `hadBirthday` says whether it has come yet;
 * unanswered counts as not yet.
 */
export function birthDateForMonth(year: number, month: number, hadBirthday: boolean | undefined, now = new Date()) {
  if (month !== now.getMonth()) return new Date(year, month, 15).getTime();
  // Today 18 years ago if the birthday has come; tomorrow if not.
  return new Date(year, month, now.getDate() + (hadBirthday ? 0 : 1)).getTime();
}

/** Whether someone born then is MIN_AGE or older today. */
export function isAdult(birthDate: number, now = new Date()) {
  const birth = new Date(birthDate);
  let age = now.getFullYear() - birth.getFullYear();
  const months = now.getMonth() - birth.getMonth();
  if (months < 0 || (months === 0 && now.getDate() < birth.getDate())) age--;
  return age >= MIN_AGE;
}

export function isAllowedBirthYear(year: number, now = new Date()) {
  const { years } = birthYearRange(now);
  return year >= years[0] && year <= years[years.length - 1];
}
