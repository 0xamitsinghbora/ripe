import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { checkRedboxLogs } from "./redboxCheck";

describe("checkRedboxLogs", () => {
  test("passes clean Android and iOS logs", () => {
    const result = checkRedboxLogs({
      androidLogcat: "06-14 12:00:00.000  1234  1234 I ReactNativeJS: Running \"main\"",
      iosLogs: "2026-12-14 12:00:00.000 Ripe[1234] Running application",
    });

    assert.equal(result.passed, true);
    assert.equal(result.errors.length, 0);
    assert.equal(result.warnings.length, 0);
  });

  test("detects React Native JS RedBox errors and Android fatal crashes", () => {
    const result = checkRedboxLogs({
      androidLogcat: [
        "06-14 12:00:01.000  1234  1250 E ReactNativeJS: TypeError: Cannot read property 'calories' of undefined",
        "06-14 12:00:01.050  1234  1250 W ReactNativeJS: Possible Unhandled Promise Rejection (id: 0)",
        "06-14 12:00:02.000  1234  1234 E AndroidRuntime: FATAL EXCEPTION: main",
      ].join("\n"),
    });

    assert.equal(result.passed, false);
    assert.equal(result.errors.length, 2);
    assert.equal(result.warnings.length, 1);
  });

  test("detects iOS simulator native crashes and RCTFatal errors", () => {
    const result = checkRedboxLogs({
      iosLogs: [
        "Exception Type: EXC_CRASH (SIGABRT)",
        "RCTFatal: Unhandled JS Exception: Invariant Violation: View config not found",
      ].join("\n"),
    });

    assert.equal(result.passed, false);
    assert.equal(result.errors.length, 2);
  });
});
