export type CompositeFlowEntry = {
  screen: string;
  path: string;
};

export type CompositeFlowInput = {
  appId?: string;
  bootstrapFlowPath?: string;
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
  kind: "bootstrap" | "screen",
  name: string,
  port: number,
): void {
  lines.push("- runScript:");
  lines.push(`    file: ${yamlQuote(checkpointScriptPath)}`);
  lines.push("    env:");
  lines.push(`      KIND: ${yamlQuote(kind)}`);
  lines.push(`      NAME: ${yamlQuote(name)}`);
  lines.push(`      PORT: ${JSON.stringify(String(port))}`);
}

/**
 * Build one composite Maestro flow YAML that executes all subflows in sequence inside a single
 * Maestro session (avoiding 60s+ per-flow iOS XCUITest driver restarts).
 */
export function buildIosCompositeFlowYaml(input: CompositeFlowInput): string {
  const appId = input.appId ?? "com.ripe.app";
  const lines: string[] = [`appId: ${appId}`, "---"];

  if (input.bootstrapFlowPath) {
    lines.push(`- runFlow: ${yamlQuote(input.bootstrapFlowPath)}`);
    appendCheckpointScript(lines, input.checkpointScriptPath, "bootstrap", "bootstrap", input.port);
  }

  for (const flow of input.flows) {
    lines.push(`- runFlow: ${yamlQuote(flow.path)}`);
    appendCheckpointScript(lines, input.checkpointScriptPath, "screen", flow.screen, input.port);
  }

  return `${lines.join("\n")}\n`;
}

/** Determine which checkpoint failed if a composite Maestro run exits early. */
export function resolveIosCompositeFailure(params: {
  needsBootstrap: boolean;
  bootstrapDone: boolean;
  flowScreens: string[];
  capturedScreensCount: number;
}): string | null {
  if (params.needsBootstrap && !params.bootstrapDone) {
    return "00-bootstrap-onboard";
  }
  return params.flowScreens[params.capturedScreensCount] ?? null;
}
