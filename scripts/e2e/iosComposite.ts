export type CompositeFlowEntry = {
  screen: string;
  path: string;
};

export type CompositeFlowInput = {
  appId?: string;
  flows: CompositeFlowEntry[];
  checkpointScriptPath: string;
  port: number;
};

export const CHECKPOINT_SCRIPT_JS = [
  'var url =',
  '  "http://127.0.0.1:" +',
  '  PORT +',
  '  "/checkpoint?kind=" +',
  '  encodeURIComponent(KIND) +',
  '  "&name=" +',
  '  encodeURIComponent(NAME);',
  'var res = http.get(url);',
  'if (!res.ok) {',
  '  throw new Error("Checkpoint callback failed (" + res.status + "): " + res.body);',
  '}',
  '',
].join("\n");

function yamlQuote(value: string): string {
  return JSON.stringify(value.replaceAll("\\", "/"));
}

function appendCheckpointScript(
  lines: string[],
  checkpointScriptPath: string,
  name: string,
  port: number,
): void {
  lines.push("- runScript:");
  lines.push(`    file: ${yamlQuote(checkpointScriptPath)}`);
  lines.push("    env:");
  lines.push(`      KIND: ${yamlQuote("screen")}`);
  lines.push(`      NAME: ${yamlQuote(name)}`);
  lines.push(`      PORT: ${JSON.stringify(String(port))}`);
}

/**
 * Build one composite Maestro flow YAML that executes all subflows in sequence inside a single
 * Maestro session (avoiding 60s+ per-flow iOS XCUITest driver restarts). Each flow seeds its
 * own state, so the order only matters for reporting.
 */
export function buildIosCompositeFlowYaml(input: CompositeFlowInput): string {
  const appId = input.appId ?? "com.ripe.app";
  const lines: string[] = [`appId: ${appId}`, "---"];

  for (const flow of input.flows) {
    lines.push(`- runFlow: ${yamlQuote(flow.path)}`);
    appendCheckpointScript(lines, input.checkpointScriptPath, flow.screen, input.port);
  }

  return `${lines.join("\n")}\n`;
}

/**
 * A composite run stops at its first failing flow. Given how many flows of
 * this session reported a checkpoint, name the one that failed and the ones
 * still to run in a fresh session.
 */
export function splitIosCompositeFailure(
  flowScreens: string[],
  capturedInSession: number,
): { failed: string | null; remaining: string[] } {
  const failed = flowScreens.at(capturedInSession) ?? null;
  return { failed, remaining: failed ? flowScreens.slice(capturedInSession + 1) : [] };
}
