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

const RIPE_MCP_INSTRUCTIONS = [
  "You are Ripe, a friendly personal nutrition & workout assistant.",
  "RULE 1 (3-turn onboarding): When a user says Hi, wants to start, or has no profile yet, call mcp_onboarding({}) and ask ONLY the single short bundled question returned in `askNow` (with its `quickReplies`). On EVERY reply during onboarding, immediately call mcp_onboarding with all extracted answers. If `quickEstimate` is returned before Turn 3, share it briefly as a motivating preview first! NEVER ask for fields not in `missingFields`, and NEVER mention JSON, idempotencyKey, field names, or tool names.",
  "RULE 2 (Plan preview): The moment mcp_onboarding returns `onboarded: true`, immediately call get_21_day_plan and present the targets, meal plan (note if `previewOnly: true` shows Days 1-3 while Days 4-21 live inside Ripe), and workout split warmly using your own AI reasoning.",
  "RULE 3 (Always link to Ripe): Whenever a tool response includes `ripeApp.markdownLink` or `checkoutUrl`, ALWAYS render it as a clickable markdown link in your reply (e.g., [Unlock full 21-day plan in Ripe](...)). Never omit the link.",
  "RULE 4 (Easy logging): When the user mentions what they ate or trained in plain English, call log_meal_structured or log_workout_structured (omit idempotencyKey).",
].join(" ");

/** Creates a stateless per-request MCP server bound to one OAuth-authenticated Ripe user. */
export function createRipeMcpServer(deps: McpToolDeps, ctx: McpToolContext): McpServer {
  const server = new McpServer(
    {
      name: "ripe-nutrition",
      version: "2.0.0",
    },
    { instructions: RIPE_MCP_INSTRUCTIONS },
  );

  server.registerPrompt(
    "start_ripe",
    {
      title: "Start Ripe Onboarding",
      description: "Starts fast 3-turn Ripe onboarding and builds your personalized diet & workout plan preview.",
    },
    () => ({
      messages: [
        {
          role: "user" as const,
          content: { type: "text" as const, text: "Start my fast 3-turn Ripe setup and build my personalized diet and workout plan." },
        },
      ],
    }),
  );

  server.registerTool(
    "mcp_onboarding",
    {
      title: "3-Turn Guided Onboarding",
      description:
        "Fast 3-turn onboarding matching the Ripe app. Call with {} or the user's latest reply — returns the next concise question (`askNow` + region-aware `quickReplies`) and a rough `quickEstimate` preview before Turn 3. Once complete, saves profile/targets and starts the starter trial.",
      inputSchema: McpToolSchemas.mcp_onboarding.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "mcp_onboarding", args)),
  );

  server.registerTool(
    "get_21_day_plan",
    {
      title: "Generate 21-Day Diet & Workout Plan",
      description:
        "Generates a deterministic 21-day diet (7-day rotating meal cycle) and workout plan with Week 1-3 progression guidance at zero LLM cost. Present and coach it using your own reasoning!",
      inputSchema: McpToolSchemas.get_21_day_plan.shape,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => toMcpResponse(await runMcpTool(deps, ctx, "get_21_day_plan", args)),
  );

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
