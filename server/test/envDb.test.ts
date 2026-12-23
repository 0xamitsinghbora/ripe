import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { openDb } from "../src/db/client";
import { getProductionAuthWarnings, loadEnv } from "../src/env";

describe("database config", () => {
  test("requires DATABASE_URL in development and production", () => {
    assert.throws(() => loadEnv({}), /DATABASE_URL is required/);
    assert.throws(() => loadEnv({ NODE_ENV: "development", DATABASE_URL: "" }), /DATABASE_URL is required/);
    assert.throws(() => loadEnv({ NODE_ENV: "production" }), /DATABASE_URL is required/);
  });

  test("rejects non-postgres DATABASE_URL values", () => {
    assert.throws(() => loadEnv({ NODE_ENV: "test", DATABASE_URL: "mysql://localhost:3306/ripe" }), /postgres/);
  });

  test("accepts postgres:// and postgresql:// URLs", () => {
    assert.equal(
      loadEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://ripe:ripe@localhost:5432/ripe" }).DATABASE_URL,
      "postgres://ripe:ripe@localhost:5432/ripe",
    );
    assert.equal(
      loadEnv({ NODE_ENV: "test", DATABASE_URL: "postgresql://ripe:ripe@localhost:5432/ripe" }).DATABASE_URL,
      "postgresql://ripe:ripe@localhost:5432/ripe",
    );
  });

  test("requires BETTER_AUTH_SECRET in development and production", () => {
    const dbUrl = "postgres://ripe:ripe@localhost:5432/ripe";
    assert.throws(() => loadEnv({ NODE_ENV: "development", DATABASE_URL: dbUrl }), /BETTER_AUTH_SECRET/);
    assert.throws(() => loadEnv({ NODE_ENV: "production", DATABASE_URL: dbUrl }), /BETTER_AUTH_SECRET/);
  });

  test("openDb fails when databaseUrl is empty", async () => {
    await assert.rejects(() => openDb(""), /DATABASE_URL is required/);
  });

  test("EVERYONE_PRO is on until it is set to false", () => {
    const dbUrl = "postgres://ripe:ripe@localhost:5432/ripe";
    assert.equal(loadEnv({ NODE_ENV: "test", DATABASE_URL: dbUrl }).EVERYONE_PRO, true);
    assert.equal(loadEnv({ NODE_ENV: "test", DATABASE_URL: dbUrl, EVERYONE_PRO: "false" }).EVERYONE_PRO, false);
  });

  test("AUTH_REQUIRED defaults to true in production and false otherwise", () => {
    const dbUrl = "postgres://ripe:ripe@localhost:5432/ripe";
    assert.equal(
      loadEnv({
        NODE_ENV: "development",
        DATABASE_URL: dbUrl,
        BETTER_AUTH_SECRET: "dev-secret-at-least-32-bytes-long!!",
      }).AUTH_REQUIRED,
      false,
    );
    assert.equal(
      loadEnv({
        NODE_ENV: "production",
        DATABASE_URL: dbUrl,
        BETTER_AUTH_SECRET: "prod-secret-at-least-32-bytes-long!!",
      }).AUTH_REQUIRED,
      true,
    );
  });

  test("getProductionAuthWarnings flags missing production auth URL, Resend key, and Valkey URL", () => {
    const dbUrl = "postgres://ripe:ripe@localhost:5432/ripe";
    const incomplete = loadEnv({
      NODE_ENV: "production",
      DATABASE_URL: dbUrl,
      BETTER_AUTH_SECRET: "prod-secret-at-least-32-bytes-long!!",
    });
    const warnings = getProductionAuthWarnings(incomplete);
    assert.equal(warnings.length, 6);
    assert.ok(warnings.some((w) => w.includes("BETTER_AUTH_URL")));
    assert.ok(warnings.some((w) => w.includes("RESEND_API_KEY")));
    assert.ok(warnings.some((w) => w.includes("VALKEY_URL")));
    assert.ok(warnings.some((w) => w.includes("TRUSTED_PROXY")));
    assert.ok(warnings.some((w) => w.includes("EVERYONE_PRO")));
    assert.ok(warnings.some((w) => w.includes("AI_DAILY_GLOBAL_LIMIT")));

    const complete = loadEnv({
      NODE_ENV: "production",
      DATABASE_URL: dbUrl,
      BETTER_AUTH_SECRET: "prod-secret-at-least-32-bytes-long!!",
      BETTER_AUTH_URL: "https://api.ripe.app",
      RESEND_API_KEY: "re_test_123",
      VALKEY_URL: "redis://valkey:6379",
      TRUSTED_PROXY: "1",
      EVERYONE_PRO: "false",
      AI_DAILY_GLOBAL_LIMIT: "10000",
      CORS_ORIGINS: "https://app.ripe.app, https://admin.ripe.app",
    });
    assert.deepEqual(getProductionAuthWarnings(complete), []);
    assert.deepEqual(complete.CORS_ORIGINS, ["https://app.ripe.app", "https://admin.ripe.app"]);
  });
});
