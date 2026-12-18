import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { idleTimer, pauseTimer, remainingSeconds, startTimer, tickTimer, timerProgress } from "./cookTimer";

describe("cookTimer", () => {
  it("counts down from start", () => {
    const running = startTimer(idleTimer(180), 1_000);
    assert.equal(remainingSeconds(running, 1_000), 180);
    assert.equal(remainingSeconds(running, 61_000), 120);
    assert.equal(timerProgress(running, 91_000), 0.5);
  });

  it("pauses and resumes without losing time", () => {
    const running = startTimer(idleTimer(60), 0);
    const paused = pauseTimer(running, 20_000);
    assert.equal(remainingSeconds(paused, 500_000), 40);
    const resumed = startTimer(paused, 500_000);
    assert.equal(remainingSeconds(resumed, 510_000), 30);
  });

  it("finishes when time is up, even after a long sleep", () => {
    const running = startTimer(idleTimer(30), 0);
    assert.equal(tickTimer(running, 10_000).status, "running");
    const done = tickTimer(running, 999_000);
    assert.equal(done.status, "done");
    assert.equal(remainingSeconds(done, 999_000), 0);
  });

  it("ignores pause when not running and start when running", () => {
    const idle = idleTimer(10);
    assert.equal(pauseTimer(idle, 5), idle);
    const running = startTimer(idle, 0);
    assert.equal(startTimer(running, 4_000), running);
  });

  it("treats a zero-length timer as complete", () => {
    assert.equal(timerProgress(idleTimer(0), 0), 1);
  });
});
