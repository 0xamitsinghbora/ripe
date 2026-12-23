import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiRequestError } from "@/lib/api/errors";
import type { DietPlan } from "@/shared/plans";
import { plansOnDevice, withDeviceFallback } from "./deviceFallback";

void test("plans are made on the phone when the server can't be reached, not when it refuses", () => {
  assert.equal(plansOnDevice(new ApiRequestError("offline", "no network")), true);
  assert.equal(plansOnDevice(new ApiRequestError("timeout", "slow")), true);
  assert.equal(plansOnDevice(new ApiRequestError("internal", "boom", 500)), true);
  assert.equal(plansOnDevice(new ApiRequestError("bad_request", "nope", 400)), false);
  assert.equal(plansOnDevice(new ApiRequestError("forbidden", "gated", 403)), false);
  assert.equal(plansOnDevice(new ApiRequestError("rate_limited", "slow down", 429)), false);
  assert.equal(plansOnDevice(new Error("other")), false);
});

void test("prefers server plan, and rethrows 4xx rejections", async () => {
  const serverPlan: DietPlan = {
    id: "server-1",
    days: [{ meals: [{ name: "Poha", foods: [], totalCalories: 400 }], totalCalories: 400, totalMacros: { protein: 12, fat: 8, carbs: 70 } }],
  };
  let localCalled = 0;
  const resolved = await withDeviceFallback(() => Promise.resolve(serverPlan), () => {
    localCalled += 1;
    return serverPlan;
  });
  assert.equal(resolved.id, "server-1");
  assert.equal(localCalled, 0);

  await assert.rejects(
    () => withDeviceFallback(() => Promise.reject(new ApiRequestError("bad_request", "bad", 400)), () => serverPlan),
    (err: unknown) => err instanceof ApiRequestError && err.code === "bad_request"
  );
});
