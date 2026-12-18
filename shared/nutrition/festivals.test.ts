import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDays } from "./dayTargets";
import { FESTIVALS, FESTIVAL_DATES, festivalBanking, upcomingFestival } from "./festivals";

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).setHours(0, 0, 0, 0);
const diwali = [day(2027, 10, 29), day(2027, 10, 30)];

describe("upcomingFestival", () => {
  it("shows a festival 1 to 5 days ahead", () => {
    assert.deepEqual(upcomingFestival(day(2027, 10, 24)), { festival: "diwali", days: diwali });
    assert.equal(upcomingFestival(day(2027, 10, 23)), null);
    assert.equal(upcomingFestival(day(2027, 10, 29)), null);
  });

  it("only for festivals the user keeps", () => {
    assert.equal(upcomingFestival(day(2027, 10, 26), ["christmas"]), null);
  });

  it("has well-formed dates", () => {
    for (const e of FESTIVAL_DATES) for (const d of e.days) assert.match(d, /^\d{4}-\d{2}-\d{2}$/);
  });

  it("has a 2027 date for every festival", () => {
    for (const f of FESTIVALS) {
      assert.ok(FESTIVAL_DATES.some((e) => e.festival === f && e.days[0].startsWith("2027-")), f);
    }
  });

  it("offers Durga Puja as its two agreed days", () => {
    assert.deepEqual(upcomingFestival(day(2027, 10, 3)), { festival: "durga_puja", days: [day(2027, 10, 6), day(2027, 10, 7)] });
  });
});

describe("festivalBanking", () => {
  const base = { id: "f", base: 2000, floor: 1200, festivalDays: diwali };

  it("trims 4 days before and adds the same to the festival days", () => {
    const adj = festivalBanking({ ...base, today: day(2027, 10, 24) });
    const bank = adj.filter((a) => a.reason === "festival_bank");
    const feast = adj.filter((a) => a.reason === "festival_day");
    assert.deepEqual(bank.map((a) => a.day), [day(2027, 10, 25), day(2027, 10, 26), day(2027, 10, 27), day(2027, 10, 28)]);
    assert.ok(bank.every((a) => a.kcal === -100));
    assert.deepEqual(feast.map((a) => a.kcal), [200, 200]);
    assert.equal(adj.reduce((s, a) => s + a.kcal, 0), 0);
  });

  it("uses fewer days when the festival is close, and keeps totals equal", () => {
    const adj = festivalBanking({ ...base, festivalDays: [day(2027, 10, 29)], today: day(2027, 10, 27) });
    assert.equal(adj.filter((a) => a.reason === "festival_bank").length, 2);
    assert.equal(adj.reduce((s, a) => s + a.kcal, 0), 0);
  });

  it("respects the floor and paused days", () => {
    const low = festivalBanking({ ...base, base: 1250, today: day(2027, 10, 24) });
    assert.ok(low.filter((a) => a.reason === "festival_bank").every((a) => a.kcal === -50));
    assert.deepEqual(festivalBanking({ ...base, base: 1200, today: day(2027, 10, 24) }), []);
    const pause = { from: day(2027, 10, 25), until: day(2027, 10, 27), reason: "busy" as const, maintenanceKcal: 2400 };
    assert.equal(festivalBanking({ ...base, today: day(2027, 10, 24), pause }).filter((a) => a.reason === "festival_bank").length, 2);
  });

  it("does nothing once the festival has started", () => {
    assert.deepEqual(festivalBanking({ ...base, today: day(2027, 10, 29) }), []);
    assert.deepEqual(festivalBanking({ ...base, festivalDays: [], today: day(2027, 10, 20) }), []);
    assert.equal(addDays(day(2027, 10, 29), 1), diwali[1]);
  });

  it("splits an odd total with the remainder on the first day", () => {
    const even = festivalBanking({ ...base, today: day(2027, 10, 26), festivalDays: [...diwali, day(2027, 10, 31)] });
    assert.deepEqual(even.filter((a) => a.reason === "festival_day").map((a) => a.kcal), [100, 100, 100]);
    const odd = festivalBanking({ ...base, today: day(2027, 10, 25), festivalDays: [...diwali, day(2027, 10, 31)] });
    assert.deepEqual(odd.filter((a) => a.reason === "festival_day").map((a) => a.kcal), [134, 133, 133]);
    assert.equal(odd.reduce((s, a) => s + a.kcal, 0), 0);
  });
});
