import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { StorageLike } from "@/lib/storage/migrations";
import {
  PRICING_COUNTRY_OVERRIDE_KEY,
  readPricingCountryOverride,
  resolvePricingCountryCode,
  writePricingCountryOverride,
} from "./regionLogic";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string | number | boolean>();
  return {
    getString: (k) => {
      const v = map.get(k);
      return typeof v === "string" ? v : undefined;
    },
    getNumber: (k) => {
      const v = map.get(k);
      return typeof v === "number" ? v : undefined;
    },
    set: (k, v) => {
      map.set(k, v);
    },
    delete: (k) => {
      map.delete(k);
    },
  };
}

describe("pricing region detection", () => {
  test("prefers explicit override, then device locale, then profile country, then US", () => {
    assert.equal(
      resolvePricingCountryCode({
        overrideCode: "gb",
        locales: [{ regionCode: "AU" }],
        profileCountry: "IN",
      }),
      "GB",
    );
    assert.equal(
      resolvePricingCountryCode({
        locales: [{ regionCode: null }, { regionCode: "au" }],
        profileCountry: "IN",
      }),
      "AU",
    );
    assert.equal(
      resolvePricingCountryCode({
        locales: [],
        profileCountry: "in",
      }),
      "IN",
    );
    assert.equal(resolvePricingCountryCode({ locales: [] }), "US");
  });

  test("persists and clears country override in storage", () => {
    const store = createMemoryStorage();
    assert.equal(readPricingCountryOverride(store), null);
    writePricingCountryOverride(store, "sg");
    assert.equal(store.getString(PRICING_COUNTRY_OVERRIDE_KEY), "SG");
    assert.equal(readPricingCountryOverride(store), "SG");
    writePricingCountryOverride(store, null);
    assert.equal(readPricingCountryOverride(store), null);
  });
});
