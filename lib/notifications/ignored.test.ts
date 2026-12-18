import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kindsToMute, newlyDelivered, pruneHistory, type Delivery } from "./ignored";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = 100 * DAY;

const daily = (kind: Delivery["kind"], days: number): Delivery[] =>
  Array.from({ length: days }, (_, i) => ({ kind, at: NOW - (i + 1) * DAY }));

describe("kindsToMute", () => {
  it("mutes a kind ignored all week", () => {
    assert.deepEqual(kindsToMute(daily("hydration", 7), [], NOW), ["hydration"]);
  });

  it("keeps a kind the user answered once", () => {
    const deliveries = daily("hydration", 7);
    const opens = [deliveries[3].at + 20 * 60_000];
    assert.deepEqual(kindsToMute(deliveries, opens, NOW), []);
  });

  it("does not count opens long after the reminder", () => {
    const deliveries = daily("meal", 5);
    const opens = deliveries.map((d) => d.at + 3 * HOUR);
    assert.deepEqual(kindsToMute(deliveries, opens, NOW), ["meal"]);
  });

  it("needs at least 4 ignored in the last week", () => {
    assert.deepEqual(kindsToMute(daily("prep", 3), [], NOW), []);
    const old = daily("prep", 12).filter((d) => NOW - d.at > 7 * DAY);
    assert.deepEqual(kindsToMute(old, [], NOW), []);
  });

  it("waits for the last reminder's hour before judging it", () => {
    const deliveries: Delivery[] = [...daily("nudge", 3), { kind: "nudge", at: NOW - 10 * 60_000 }];
    assert.deepEqual(kindsToMute(deliveries, [], NOW), []);
  });

  it("never mutes the weekly report and judges kinds separately", () => {
    const hydration = daily("hydration", 6).map((d) => ({ ...d, at: d.at + 5 * HOUR }));
    const deliveries = [...daily("weekly", 6), ...hydration, ...daily("meal", 6)];
    const opens = [deliveries.find((d) => d.kind === "meal")!.at + 60_000];
    assert.deepEqual(kindsToMute(deliveries, opens, NOW), ["hydration"]);
  });
});

describe("newlyDelivered and pruneHistory", () => {
  it("finds scheduled reminders whose time passed", () => {
    const scheduled: Delivery[] = [
      { kind: "meal", at: NOW - HOUR },
      { kind: "meal", at: NOW + HOUR },
    ];
    assert.deepEqual(newlyDelivered(scheduled, NOW), [{ kind: "meal", at: NOW - HOUR }]);
  });

  it("keeps two weeks", () => {
    assert.deepEqual(pruneHistory([NOW - 15 * DAY, NOW - DAY], NOW), [NOW - DAY]);
    assert.equal(pruneHistory(daily("meal", 20), NOW).length, 14);
  });
});
