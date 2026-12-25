/**
 * Idempotently seeds or updates OAuth 2.1 clients in `mcp_oauth_clients`.
 *
 * Usage:
 *   # Local dev test client (localhost + ChatGPT/Gemini placeholders):
 *   npm --prefix server run mcp:seed-clients -- --dev
 *
 *   # Production / custom client via env:
 *   MCP_CLIENT_ID=chatgpt-prod \
 *   MCP_CLIENT_NAME="ChatGPT" \
 *   MCP_CLIENT_REDIRECT_URIS="https://chatgpt.com/aip/callback" \
 *   npm --prefix server run mcp:seed-clients
 */
import { MCP_SCOPES } from "../../../shared/mcp";
import { openDb } from "../../src/db/client";
import { mcpOauthClients } from "../../src/db/schema";

const DEV_CLIENTS = [
  {
    clientId: "ripe-chatgpt-dev",
    name: "ChatGPT (Dev)",
    redirectUris: ["https://chatgpt.com/aip/callback", "http://localhost:3000/callback"],
    allowedScopes: [...MCP_SCOPES],
  },
  {
    clientId: "ripe-gemini-dev",
    name: "Google Gemini (Dev)",
    redirectUris: ["https://gemini.google.com/callback", "http://localhost:3000/callback"],
    allowedScopes: [...MCP_SCOPES],
  },
];

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required (set it in server/.env or the environment).");
  }

  const isDev = process.argv.includes("--dev");
  const customClientId = process.env.MCP_CLIENT_ID?.trim();
  const customName = process.env.MCP_CLIENT_NAME?.trim();
  const customRedirects = (process.env.MCP_CLIENT_REDIRECT_URIS ?? "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  const clientsToSeed = isDev
    ? DEV_CLIENTS
    : customClientId && customName && customRedirects.length > 0
      ? [
          {
            clientId: customClientId,
            name: customName,
            redirectUris: customRedirects,
            allowedScopes: [...MCP_SCOPES],
          },
        ]
      : [];

  if (clientsToSeed.length === 0) {
    console.error(
      "Pass --dev for local dev clients, or set MCP_CLIENT_ID, MCP_CLIENT_NAME, and MCP_CLIENT_REDIRECT_URIS.",
    );
    process.exitCode = 1;
    return;
  }

  const { db, close } = await openDb(databaseUrl, { runMigrations: false });
  try {
    for (const client of clientsToSeed) {
      await db
        .insert(mcpOauthClients)
        .values({
          clientId: client.clientId,
          name: client.name,
          redirectUris: client.redirectUris,
          allowedScopes: client.allowedScopes,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: mcpOauthClients.clientId,
          set: {
            name: client.name,
            redirectUris: client.redirectUris,
            allowedScopes: client.allowedScopes,
            isActive: true,
          },
        });
      console.log(`[mcp:seed] Upserted client '${client.clientId}' (${client.redirectUris.length} redirect URIs)`);
    }
  } finally {
    await close();
  }
}

void main();
