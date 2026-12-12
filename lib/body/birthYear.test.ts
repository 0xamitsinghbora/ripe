import assert from "node:assert/strict";
import { test } from "node:test";
import { birthDateForMonth, birthDateForYear, birthYearRange, isAdult, MIN_AGE, needsBirthMonth } from "./birthYear";

function ageOn(birth: number, now: Date) {
  const b = new Date(birth);
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

test("the youngest year needs the month: until then it doesn't pass as adult (ISS-034)", () => {
  for (let month = 0; month < 12; month++) {
    const now = new Date(2026, month, 15);
    const { years } = birthYearRange(now);
    const youngest = years[years.length - 1];
    assert.ok(needsBirthMonth(youngest, now));
    assert.ok(!needsBirthMonth(youngest - 1, now));
    assert.equal(isAdult(birthDateForYear(youngest, now), now), false);
  }
  // On 31 December everyone born in the youngest year is 18.
  const lastDay = new Date(2026, 11, 31);
  assert.ok(isAdult(birthDateForYear(2008, lastDay), lastDay));
});

test("born late 2008, asked on 7 Dec 2026: only those whose birthday has come get in (ISS-034)", () => {
  const now = new Date(2026, 11, 7);
  assert.ok(isAdult(birthDateForMonth(2008, 10, undefined, now), now), "November: 18");
  assert.ok(!isAdult(birthDateForMonth(2008, 11, undefined, now), now), "December, unanswered: not yet");
  assert.ok(!isAdult(birthDateForMonth(2008, 11, false, now), now), "December, not yet: 17");
  assert.ok(isAdult(birthDateForMonth(2008, 11, true, now), now), "December, already: 18");
  assert.equal(ageOn(birthDateForMonth(2008, 11, true, now), now), MIN_AGE);
  // On the last day of a month "not yet" rolls into the next month and still blocks.
  const end = new Date(2026, 10, 30);
  assert.ok(!isAdult(birthDateForMonth(2008, 10, false, end), end));
  // Earlier in the year, a later month is under 18.
  const march = new Date(2026, 2, 1);
  assert.ok(!isAdult(birthDateForMonth(2008, 6, undefined, march), march));
});

test("other years stay on 1 July", () => {
  const now = new Date(2026, 2, 1);
  assert.equal(birthDateForYear(1998, now), new Date(1998, 6, 1).getTime());
});
