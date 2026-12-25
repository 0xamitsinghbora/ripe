// eslint-disable-next-line import/no-unresolved -- package.json exports map resolved by Node & tsc
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpToolSchemas, runMcpTool, type McpToolContext, type McpToolDeps } from "./tools";

function toMcpResponse(result: { isError?: boolean; data: Record<string, unknown> }) {
  return {
    ...(result.isError ? { isError: true } : {}),
    content: [{ type: "text" as const, text: JSON.stringify(result.data) }],
    structuredContent: result.data,
  };
}

/** Creates a stateless per-request MCP server bound to one OAuth-authenticated Ripe user. */
export function createRipeMcpServer(deps: McpToolDeps, ctx: McpToolContext): McpServer {
  const server = new McpServer({
    name: "ripe-nutrition",
    version: "1.0.0",
  });

  server.registerTool(
    "get_today_summary",
    {
      title: "Get Today's Nutrition Summary",
      description:
        "Returns today's macro targets, logged calories/macros (including pending assistant inbox items), and lastSyncedAt timestamp. Pro adds 7-day trends.",
      inputSchema: McpToolSchemas.get_today_summary.shape,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "get_today_summary", args)),
  );

  server.registerTool(
    "lookup_barcode",
    {
      title: "Lookup Packaged Food Barcode",
      description: "Deterministically looks up nutrition info for an 8-14 digit EAN/UPC barcode.",
      inputSchema: McpToolSchemas.lookup_barcode.shape,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "lookup_barcode", args)),
  );

  server.registerTool(
    "check_meal_feasibility",
    {
      title: "Check 1-Day Meal Plan Feasibility",
      description: "Deterministically checks whether a protein/calorie target fits a given diet and monthly budget.",
      inputSchema: McpToolSchemas.check_meal_feasibility.shape,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "check_meal_feasibility", args)),
  );

  server.registerTool(
    "log_meal_structured",
    {
      title: "Log Meal to Ripe Inbox",
      description:
        "Queues a structured meal entry into the user's conflict-safe Ripe sync inbox so it merges into mobile MMKV without overwriting offline logs.",
      inputSchema: McpToolSchemas.log_meal_structured.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "log_meal_structured", args)),
  );

  server.registerTool(
    "log_workout_structured",
    {
      title: "Log Workout to Ripe Inbox",
      description:
        "Queues a structured workout session into the user's conflict-safe Ripe sync inbox.",
      inputSchema: McpToolSchemas.log_workout_structured.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "log_workout_structured", args)),
  );

  server.registerTool(
    "swap_meal",
    {
      title: "Swap Planned Meal (Pro)",
      description: "Returns deterministic meal alternatives matching diet, calories, budget, and preference.",
      inputSchema: McpToolSchemas.swap_meal.shape,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "swap_meal", args)),
  );

  server.registerTool(
    "get_nutrition_recalibration",
    {
      title: "Get Adaptive TDEE Recalibration (Pro)",
      description: "Returns trend weight, estimated maintenance burn, and weekly plan adjustment guidance from synced Ripe logs.",
      inputSchema: McpToolSchemas.get_nutrition_recalibration.shape,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "get_nutrition_recalibration", args)),
  );

  server.registerTool(
    "ask_ripe_coach",
    {
      title: "Ask Ripe Coach (Pro)",
      description: "Answers a nutrition or training question using Ripe's deterministic templates and coaching model.",
      inputSchema: McpToolSchemas.ask_ripe_coach.shape,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "ask_ripe_coach", args)),
  );

  server.registerTool(
    "get_meal_recipe",
    {
      title: "Get Meal Recipe",
      description: "Fetches a scaled prebuilt recipe (free) or generates a custom recipe (Pro).",
      inputSchema: McpToolSchemas.get_meal_recipe.shape,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "get_meal_recipe", args)),
  );

  server.registerTool(
    "get_upgrade_checkout",
    {
      title: "Get Ripe Pro Web Checkout Link",
      description:
        "Creates a short-lived Stripe/Razorpay web checkout link for non-Pro users. Checks all subscription sources first so existing mobile subscribers are never double-billed.",
      inputSchema: McpToolSchemas.get_upgrade_checkout.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "get_upgrade_checkout", args)),
  );

  return server;
}
