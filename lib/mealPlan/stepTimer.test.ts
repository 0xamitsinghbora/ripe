import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatTimer, parseStepTimer } from "./stepTimer";

describe("parseStepTimer", () => {
  it("reads minutes and marks the phrase", () => {
    const text = "Add the paneer and cook on low for 3 minutes, stirring gently.";
    const timer = parseStepTimer(text);
    assert.ok(timer);
    assert.equal(timer.seconds, 180);
    assert.equal(text.slice(timer.start, timer.end), "3 minutes");
  });

  it("uses the upper end of a range", () => {
    assert.equal(parseStepTimer("Simmer 10-12 min")?.seconds, 720);
    assert.equal(parseStepTimer("Simmer 10 to 12 mins")?.seconds, 720);
    assert.equal(parseStepTimer("Fry for 1–2 min")?.seconds, 120);
  });

  it("reads seconds, hours and words", () => {
    assert.equal(parseStepTimer("Rest for 30 sec")?.seconds, 30);
    assert.equal(parseStepTimer("Bake for an hour")?.seconds, 3600);
    assert.equal(parseStepTimer("Bake for 1.5 hours")?.seconds, 5400);
    assert.equal(parseStepTimer("Cook for two and a half minutes")?.seconds, 150);
    assert.equal(parseStepTimer("Rest ½ hour")?.seconds, 1800);
  });

  it("reads a compact unit after a digit", () => {
    assert.equal(parseStepTimer("Grill 8m each side")?.seconds, 480);
  });

  it("returns null when there is no time", () => {
    assert.equal(parseStepTimer("Chop the onions finely."), null);
    assert.equal(parseStepTimer("Add 2 tsp oil and a pinch of salt"), null);
    assert.equal(parseStepTimer(""), null);
  });

  it("ignores long waits that are not step timers", () => {
    assert.equal(parseStepTimer("Soak overnight, about 14 hours"), null);
  });
});

describe("formatTimer", () => {
  it("formats minutes and hours", () => {
    assert.equal(formatTimer(117), "1:57");
    assert.equal(formatTimer(0), "0:00");
    assert.equal(formatTimer(3725), "1:02:05");
    assert.equal(formatTimer(-4), "0:00");
  });
});
