import assert from "node:assert/strict";
import { test } from "node:test";
import { onCaptureRequest, requestCapture } from "./captureBus";

test("captureBus: reaches listeners until they leave", () => {
  const heard: string[] = [];
  const stop = onCaptureRequest((request) => heard.push(request));
  requestCapture("type");
  requestCapture("say");
  stop();
  requestCapture("type");
  assert.deepEqual(heard, ["type", "say"]);
});
