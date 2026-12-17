import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { openDb } from "../src/db/client";
import { loadEnv } from "../src/env";

describe("database config", () => {
  test("requires DATABASE_URL in development and production", () => {
    assert.throws(() => loadEnv({}), /DATABASE_URL is required/);
    assert.throws(() => loadEnv({ NODE_ENV: "development", DATABASE_URL: "" }), /DATABASE_URL is required/);
    assert.throws(() => loadEnv({ NODE_ENV: "production" }), /DATABASE_URL is required/);
  });

  test("rejects non-postgres DATABASE_URL values", () => {
    assert.throws(() => loadEnv({ DATABASE_URL: "mysql://localhost:3306/ripe" }), /postgres/);
  });

  test("accepts postgres:// and postgresql:// URLs", () => {
    assert.equal(
      loadEnv({ DATABASE_URL: "postgres://ripe:ripe@localhost:5432/ripe" }).DATABASE_URL,
      "postgres://ripe:ripe@localhost:5432/ripe",
    );
    assert.equal(
      loadEnv({ DATABASE_URL: "postgresql://ripe:ripe@localhost:5432/ripe" }).DATABASE_URL,
      "postgresql://ripe:ripe@localhost:5432/ripe",
    );
  });

  test("openDb fails when databaseUrl is empty", async () => {
    await assert.rejects(() => openDb(""), /DATABASE_URL is required/);
  });

  test("AUTH_REQUIRED defaults to true in production and false otherwise", () => {
    const dbUrl = "postgres://ripe:ripe@localhost:5432/ripe";
    assert.equal(loadEnv({ NODE_ENV: "development", DATABASE_URL: dbUrl }).AUTH_REQUIRED, false);
    assert.equal(
      loadEnv({
        NODE_ENV: "production",
        DATABASE_URL: dbUrl,
        BETTER_AUTH_SECRET: "prod-secret-at-least-32-bytes-long!!",
      }).AUTH_REQUIRED,
      true,
    );
  });
});
